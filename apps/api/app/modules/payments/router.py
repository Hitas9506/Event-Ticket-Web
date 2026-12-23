import hmac
import io
import logging
from datetime import datetime, timezone
from decimal import Decimal
from typing import Annotated

import qrcode
import qrcode.image.svg
from fastapi import APIRouter, Depends, HTTPException, Path, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db, transaction_lock, with_row_lock
from app.core.security import get_current_user, get_optional_user, require_admin
from app.modules.auth.models import User
from app.modules.bookings.models import Booking
from app.modules.bookings.service import _to_utc, hold_ref_for
from app.modules.events.service import release_tickets
from app.modules.payments.models import Payment, PaymentAnomaly
from app.modules.payments.schemas import PaymentAnomalyOut, PaymentOut, PaymentStats, WebhookIn
from app.modules.payments.vietqr import build_vietqr_payload

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/payments", tags=["payments"])


@router.get("", response_model=list[PaymentOut], dependencies=[Depends(require_admin)])
def list_payments(db: Annotated[Session, Depends(get_db)]):
    rows = db.scalars(select(Payment).order_by(Payment.id.desc())).all()
    return [PaymentOut.model_validate(r) for r in rows]


@router.get("/stats", response_model=PaymentStats, dependencies=[Depends(require_admin)])
def get_stats(db: Annotated[Session, Depends(get_db)]):
    rows = db.scalars(select(Payment)).all()
    return PaymentStats(
        total=len(rows),
        pending=sum(1 for p in rows if p.status == "PENDING"),
        success=sum(1 for p in rows if p.status == "SUCCESS"),
        failed=sum(1 for p in rows if p.status == "FAILED"),
        revenue=float(sum((p.amount for p in rows if p.status == "SUCCESS"), Decimal("0"))),
    )


@router.get("/anomalies", response_model=list[PaymentAnomalyOut], dependencies=[Depends(require_admin)])
def list_anomalies(db: Annotated[Session, Depends(get_db)]):
    rows = db.scalars(select(PaymentAnomaly).order_by(PaymentAnomaly.id.desc())).all()
    return [PaymentAnomalyOut.model_validate(r) for r in rows]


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


@router.post("/{payment_id}/webhook", response_model=PaymentOut)
def payment_webhook(
    payment_id: Annotated[int, Path(gt=0)],
    payload: WebhookIn,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User | None, Depends(get_optional_user)],
):
    settings = get_settings()
    is_admin = current_user is not None and current_user.role == "ADMIN"
    secret_valid = hmac.compare_digest(payload.secret or "", settings.webhook_secret)
    if not is_admin and not secret_valid:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Xác thực webhook không hợp lệ")

    with transaction_lock(db):
        payment = db.scalar(with_row_lock(select(Payment).where(Payment.id == payment_id), db))
        if not payment:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy hóa đơn")

        booking = db.scalar(with_row_lock(select(Booking).where(Booking.id == payment.booking_id), db))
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
            payment.status = payload.status
            if payload.status == "SUCCESS":
                booking.expires_at = None
            else:
                release_tickets(db, booking.event_id, hold_ref_for(booking.user_id, booking.idempotency_key))
                booking.status = "CANCELLED"
            db.commit()
            db.refresh(payment)
            return PaymentOut.model_validate(payment)

        if payload.status == "SUCCESS" and payment.status == "SUCCESS":
            return PaymentOut.model_validate(payment)

        if payload.status == "SUCCESS":
            booking_status = booking.status if booking else None
            if booking_status == "CANCELLED":
                reason = "LATE_PAYMENT_ON_CANCELLED_BOOKING"
            elif booking_status == "EXPIRED":
                reason = "LATE_PAYMENT_ON_EXPIRED_BOOKING"
            elif payment.status == "FAILED":
                reason = "LATE_PAYMENT_ON_FAILED_PAYMENT"
            else:
                reason = "LATE_PAYMENT_UNEXPECTED_STATE"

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
                    amount=payment.amount,
                    webhook_status=payload.status,
                    payment_status_at_time=payment.status,
                    booking_status_at_time=booking_status,
                    reason=reason,
                )
            )
            db.commit()
            db.refresh(payment)

        return PaymentOut.model_validate(payment)
