import hashlib
import hmac
import io
import json
import logging
from datetime import datetime, timezone
from decimal import Decimal
from typing import Annotated

import qrcode
import qrcode.image.svg
from fastapi import APIRouter, Depends, Header, HTTPException, Path, Query, Request, Response, status
from pydantic import ValidationError
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db, run_with_deadlock_retry, transaction_lock, with_row_lock
from app.core.security import get_current_user, require_admin
from app.modules.auth.models import User
from app.modules.bookings.models import Booking
from app.modules.bookings.service import _to_utc, hold_ref_for
from app.modules.events.service import release_tickets
from app.modules.payments.models import Payment, PaymentAnomaly
from app.modules.payments.schemas import (
    AnomalyResolveIn,
    PaymentAnomalyOut,
    PaymentOut,
    PaymentStats,
    SimulatePaymentIn,
    WebhookIn,
)
from app.modules.payments.vietqr import build_vietqr_payload

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/payments", tags=["payments"])


@router.get("", response_model=list[PaymentOut], dependencies=[Depends(require_admin)])
def list_payments(
    db: Annotated[Session, Depends(get_db)],
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
):
    rows = db.scalars(select(Payment).order_by(Payment.id.desc()).offset(offset).limit(limit)).all()
    return [PaymentOut.model_validate(r) for r in rows]


@router.get("/stats", response_model=PaymentStats, dependencies=[Depends(require_admin)])
def get_stats(db: Annotated[Session, Depends(get_db)]):
    row = db.execute(
        select(
            func.count(Payment.id),
            func.coalesce(func.sum(case((Payment.status == "PENDING", 1), else_=0)), 0),
            func.coalesce(func.sum(case((Payment.status == "SUCCESS", 1), else_=0)), 0),
            func.coalesce(func.sum(case((Payment.status == "FAILED", 1), else_=0)), 0),
            func.coalesce(func.sum(case((Payment.status == "SUCCESS", Payment.amount), else_=Decimal("0"))), Decimal("0")),
        )
    ).one()
    return PaymentStats(
        total=int(row[0] or 0),
        pending=int(row[1] or 0),
        success=int(row[2] or 0),
        failed=int(row[3] or 0),
        revenue=float(row[4] or 0),
    )


@router.get("/anomalies", response_model=list[PaymentAnomalyOut], dependencies=[Depends(require_admin)])
def list_anomalies(
    db: Annotated[Session, Depends(get_db)],
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
):
    rows = db.scalars(
        select(PaymentAnomaly).order_by(PaymentAnomaly.id.desc()).offset(offset).limit(limit)
    ).all()
    return [PaymentAnomalyOut.model_validate(r) for r in rows]


@router.post("/anomalies/{anomaly_id}/resolve", response_model=PaymentAnomalyOut)
def resolve_anomaly(
    anomaly_id: Annotated[int, Path(gt=0)],
    payload: AnomalyResolveIn,
    admin_user: Annotated[User, Depends(require_admin)],
    db: Annotated[Session, Depends(get_db)],
):
    anomaly = db.get(PaymentAnomaly, anomaly_id)
    if not anomaly:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy bất thường thanh toán")
    anomaly.resolved = True
    anomaly.resolved_by = admin_user.id
    anomaly.resolved_at = datetime.now(timezone.utc)
    anomaly.resolution_note = payload.note.strip()
    db.commit()
    db.refresh(anomaly)
    return PaymentAnomalyOut.model_validate(anomaly)


@router.get("/booking/{booking_id}", response_model=list[PaymentOut])
def get_payments_by_booking(
    booking_id: Annotated[int, Path(gt=0)],
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    rows = db.scalars(
        select(Payment).where(Payment.booking_id == booking_id).order_by(Payment.id.desc())
    ).all()
    if current_user.role != "ADMIN" and any(p.user_id != current_user.id for p in rows):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Không phải hóa đơn của bạn")
    return [PaymentOut.model_validate(r) for r in rows]


@router.get("/{payment_id}", response_model=PaymentOut)
def get_payment(
    payment_id: Annotated[int, Path(gt=0)],
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    payment = db.get(Payment, payment_id)
    if not payment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy hóa đơn")
    if current_user.role != "ADMIN" and payment.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Không phải hóa đơn của bạn")
    return PaymentOut.model_validate(payment)


@router.post("/{payment_id}/report-transfer", response_model=PaymentOut)
def report_transfer(
    payment_id: Annotated[int, Path(gt=0)],
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    payment = db.get(Payment, payment_id)
    if not payment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy hóa đơn")
    if current_user.role != "ADMIN" and payment.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Không phải hóa đơn của bạn")
    if payment.status != "PENDING":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Hóa đơn không ở trạng thái chờ thanh toán")

    if payment.user_reported_transfer_at is None:
        payment.user_reported_transfer_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(payment)
    return PaymentOut.model_validate(payment)


@router.get("/{payment_id}/qr")
def get_payment_qr(
    payment_id: Annotated[int, Path(gt=0)],
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    payment = db.get(Payment, payment_id)
    if not payment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy hóa đơn")
    if current_user.role != "ADMIN" and payment.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Không phải hóa đơn của bạn")

    if payment.status != "PENDING":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Hóa đơn không còn ở trạng thái chờ thanh toán")

    booking = db.get(Booking, payment.booking_id)
    now = datetime.now(timezone.utc)
    if (
        not booking
        or booking.status != "PENDING"
        or (booking.expires_at is not None and _to_utc(booking.expires_at) <= now)
    ):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Đơn đặt vé đã hết hạn hoặc không còn hiệu lực")

    settings = get_settings()
    content = build_vietqr_payload(
        bank_bin=settings.vietqr_bank_bin,
        account_no=settings.vietqr_account_no,
        amount=payment.amount,
        description=f"EVENTBOOKING PAY{payment.id}",
    )
    img = qrcode.make(content, image_factory=qrcode.image.svg.SvgPathImage)
    buf = io.BytesIO()
    img.save(buf)
    return Response(content=buf.getvalue(), media_type="image/svg+xml")


def _apply_payment_transition(
    db: Session,
    payment_id: int,
    new_status: str,
    provider_tx_id: str | None = None,
) -> PaymentOut:
    def _op() -> PaymentOut:
        with transaction_lock(db):
            payment_meta = db.get(Payment, payment_id)
            if not payment_meta:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy hóa đơn")

            # Standardized lock order: Booking -> Payment -> TicketHold -> Event
            booking = db.scalar(with_row_lock(select(Booking).where(Booking.id == payment_meta.booking_id), db))
            payment = db.scalar(with_row_lock(select(Payment).where(Payment.id == payment_id), db))
            if not payment:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy hóa đơn")

            if provider_tx_id:
                dup_tx = db.scalar(
                    select(Payment).where(Payment.provider_tx_id == provider_tx_id, Payment.id != payment.id)
                )
                if dup_tx:
                    raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Mã giao dịch đã được xử lý")

            now = datetime.now(timezone.utc)
            if (
                booking is not None
                and booking.status == "PENDING"
                and booking.expires_at is not None
                and _to_utc(booking.expires_at) <= now
                and payment.status == "PENDING"
            ):
                payment.status = "FAILED"
                release_tickets(db, booking.event_id, hold_ref_for(booking.user_id, booking.idempotency_key))
                booking.status = "EXPIRED"

            if payment.status == "PENDING" and booking is not None and booking.status == "PENDING":
                payment.status = new_status
                if provider_tx_id:
                    payment.provider_tx_id = provider_tx_id
                if new_status == "SUCCESS":
                    booking.expires_at = None
                else:
                    release_tickets(db, booking.event_id, hold_ref_for(booking.user_id, booking.idempotency_key))
                    booking.status = "CANCELLED"
                db.commit()
                db.refresh(payment)
                return PaymentOut.model_validate(payment)

            if new_status == "SUCCESS" and payment.status == "SUCCESS":
                return PaymentOut.model_validate(payment)

            if new_status == "SUCCESS":
                booking_status = booking.status if booking else None
                if booking_status == "CANCELLED":
                    reason = "LATE_PAYMENT_ON_CANCELLED_BOOKING"
                elif booking_status == "EXPIRED":
                    reason = "LATE_PAYMENT_ON_EXPIRED_BOOKING"
                elif payment.status == "FAILED":
                    reason = "LATE_PAYMENT_ON_FAILED_PAYMENT"
                else:
                    reason = "LATE_PAYMENT_UNEXPECTED_STATE"

                existing_anomaly = None
                if provider_tx_id:
                    existing_anomaly = db.scalar(
                        select(PaymentAnomaly).where(
                            PaymentAnomaly.payment_id == payment.id,
                            PaymentAnomaly.provider_tx_id == provider_tx_id,
                        )
                    )
                if not existing_anomaly:
                    logger.warning(
                        "Payment anomaly detected: payment_id=%s booking_id=%s reason=%s",
                        payment.id,
                        payment.booking_id,
                        reason,
                    )
                    db.add(
                        PaymentAnomaly(
                            payment_id=payment.id,
                            booking_id=payment.booking_id,
                            user_id=payment.user_id,
                            provider_tx_id=provider_tx_id,
                            amount=payment.amount,
                            webhook_status=new_status,
                            payment_status_at_time=payment.status,
                            booking_status_at_time=booking_status,
                            reason=reason,
                        )
                    )
                    db.commit()
                    db.refresh(payment)

            return PaymentOut.model_validate(payment)

    return run_with_deadlock_retry(db, _op)


@router.post("/{payment_id}/webhook", response_model=PaymentOut)
async def payment_webhook(
    payment_id: Annotated[int, Path(gt=0)],
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    x_webhook_signature: Annotated[str | None, Header(alias="X-Webhook-Signature")] = None,
    x_webhook_timestamp: Annotated[str | None, Header(alias="X-Webhook-Timestamp")] = None,
):
    settings = get_settings()
    if not x_webhook_signature or not x_webhook_timestamp:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Thiếu chữ ký hoặc timestamp webhook")

    try:
        ts_int = int(x_webhook_timestamp)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Timestamp webhook không hợp lệ") from exc

    now_ts = int(datetime.now(timezone.utc).timestamp())
    if abs(now_ts - ts_int) > settings.webhook_tolerance_seconds:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Webhook đã quá hạn timestamp")

    raw_body = await request.body()
    signed_message = f"{x_webhook_timestamp}.".encode("utf-8") + raw_body
    expected_sig = hmac.new(
        settings.webhook_secret.encode("utf-8"),
        signed_message,
        hashlib.sha256,
    ).hexdigest()

    provided_sig = x_webhook_signature.removeprefix("sha256=").strip()
    if not hmac.compare_digest(provided_sig, expected_sig):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Chữ ký webhook không hợp lệ")

    try:
        payload = WebhookIn.model_validate(json.loads(raw_body.decode("utf-8")))
    except (UnicodeDecodeError, json.JSONDecodeError, ValidationError) as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Payload webhook không hợp lệ") from exc

    payment_check = db.get(Payment, payment_id)
    if not payment_check:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy hóa đơn")

    if payload.accountNo.strip() != settings.vietqr_account_no:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Số tài khoản nhận không khớp")

    if int(round(payload.amount)) != int(round(float(payment_check.amount))):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Số tiền giao dịch không khớp")

    return _apply_payment_transition(db, payment_id, payload.status, provider_tx_id=payload.transactionId.strip())


@router.post("/{payment_id}/simulate", response_model=PaymentOut, dependencies=[Depends(require_admin)])
def simulate_payment(
    payment_id: Annotated[int, Path(gt=0)],
    payload: SimulatePaymentIn,
    db: Annotated[Session, Depends(get_db)],
):
    return _apply_payment_transition(db, payment_id, payload.status, provider_tx_id=None)
