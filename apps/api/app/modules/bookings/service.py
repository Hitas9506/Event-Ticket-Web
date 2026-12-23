from datetime import datetime, timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP
import hashlib

from fastapi import HTTPException, status
from sqlalchemy import delete, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import run_with_deadlock_retry, transaction_lock, with_row_lock
from app.modules.auth.models import User
from app.modules.bookings.models import Booking
from app.modules.bookings.schemas import BookingCreate, BookingOut
from app.modules.coupons.models import Coupon
from app.modules.events.models import Event, TicketHold
from app.modules.events.service import hold_tickets, release_tickets
from app.modules.payments.models import Payment
from app.modules.payments.schemas import PaymentOut


def hold_ref_for(user_id: int, idempotency_key: str) -> str:
    digest = hashlib.sha256(f"{user_id}:{idempotency_key}".encode("utf-8")).hexdigest()
    return f"hold-{digest}"


def _to_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _attach_payment(db: Session, booking: Booking) -> BookingOut:
    payment = db.scalar(
        select(Payment).where(Payment.booking_id == booking.id).order_by(Payment.id.desc())
    )
    out = BookingOut.model_validate(booking)
    out.payment = PaymentOut.model_validate(payment) if payment else None
    return out


def _attach_payments_bulk(db: Session, bookings: list[Booking]) -> list[BookingOut]:
    if not bookings:
        return []
    booking_ids = [b.id for b in bookings]
    payments = db.scalars(
        select(Payment).where(Payment.booking_id.in_(booking_ids)).order_by(Payment.id.desc())
    ).all()
    latest_by_booking: dict[int, Payment] = {}
    for p in payments:
        if p.booking_id not in latest_by_booking:
            latest_by_booking[p.booking_id] = p

    result: list[BookingOut] = []
    for b in bookings:
        out = BookingOut.model_validate(b)
        p = latest_by_booking.get(b.id)
        out.payment = PaymentOut.model_validate(p) if p else None
        result.append(out)
    return result


def expire_stale_bookings(
    db: Session,
    event_id: int | None = None,
    user_id: int | None = None,
) -> int:
    """Expire PENDING bookings past expires_at and release their held tickets."""
    def _op() -> int:
        now = datetime.now(timezone.utc)
        with transaction_lock(db):
            stmt = select(Booking).where(
                Booking.status == "PENDING",
                Booking.expires_at.is_not(None),
                Booking.expires_at <= now,
            )
            if event_id is not None and user_id is not None:
                stmt = stmt.where(or_(Booking.event_id == event_id, Booking.user_id == user_id))
            elif event_id is not None:
                stmt = stmt.where(Booking.event_id == event_id)
            elif user_id is not None:
                stmt = stmt.where(Booking.user_id == user_id)

            stale = db.scalars(with_row_lock(stmt, db)).all()
            if not stale:
                return 0

            expired_count = 0
            for booking in stale:
                payments = db.scalars(
                    with_row_lock(select(Payment).where(Payment.booking_id == booking.id), db)
                ).all()
                if any(p.status == "SUCCESS" for p in payments):
                    booking.expires_at = None
                    continue

                for p in payments:
                    if p.status == "PENDING":
                        p.status = "FAILED"

                release_tickets(db, booking.event_id, hold_ref_for(booking.user_id, booking.idempotency_key))
                booking.status = "EXPIRED"
                expired_count += 1

            db.commit()
            return expired_count

    return run_with_deadlock_retry(db, _op)


def create_booking(db: Session, payload: BookingCreate) -> BookingOut:
    settings = get_settings()
    expire_stale_bookings(db, event_id=payload.eventId, user_id=payload.userId)

    def _op() -> BookingOut:
        with transaction_lock(db):
            user_row = db.scalar(with_row_lock(select(User).where(User.id == payload.userId), db))
            if not user_row:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy người dùng")

            existing = db.scalar(
                select(Booking).where(
                    Booking.user_id == payload.userId,
                    Booking.idempotency_key == payload.idempotencyKey,
                )
            )
            if existing:
                if (
                    existing.event_id != payload.eventId
                    or existing.quantity != payload.quantity
                    or existing.coupon_id != payload.couponId
                ):
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail="Idempotency key đã được sử dụng cho một yêu cầu khác",
                    )
                return _attach_payment(db, existing)

            ev = db.scalar(with_row_lock(select(Event).where(Event.id == payload.eventId), db))
            if not ev:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy sự kiện")

            if ev.status != "OPEN":
                raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Sự kiện hiện không mở bán vé")

            now = datetime.now(timezone.utc)
            if ev.end_at is not None and now >= _to_utc(ev.end_at):
                raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Sự kiện đã kết thúc, không thể đặt vé")
            if ev.start_at is not None and now >= _to_utc(ev.start_at):
                raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Sự kiện đã bắt đầu hoặc đã qua, không thể đặt vé")

            coupon: Coupon | None = None
            if payload.couponId is not None:
                coupon = db.get(Coupon, payload.couponId)
                if not coupon or not coupon.active:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Mã giảm giá không tồn tại hoặc đã ngừng áp dụng",
                    )

            total = Decimal(str(ev.ticket_price)) * payload.quantity
            if coupon is not None:
                total = (total * Decimal(100 - coupon.discount_percent)) / Decimal(100)
            total = total.quantize(Decimal("1"), rounding=ROUND_HALF_UP)

            if total > Decimal("0"):
                pending_count = (
                    db.scalar(
                        select(func.count(Booking.id)).where(
                            Booking.user_id == payload.userId,
                            Booking.status == "PENDING",
                            or_(Booking.expires_at.is_(None), Booking.expires_at > now),
                        )
                    )
                    or 0
                )
                if pending_count >= settings.max_pending_bookings_per_user:
                    raise HTTPException(
                        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                        detail="Bạn đang có quá nhiều đơn chờ thanh toán, vui lòng hoàn tất hoặc hủy đơn cũ trước khi đặt thêm",
                    )

            hold_ref = hold_ref_for(payload.userId, payload.idempotencyKey)
            try:
                held = hold_tickets(db, payload.eventId, payload.quantity, hold_ref)
                if not held:
                    raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Số lượng vé còn lại không đủ")

                is_free = total == Decimal("0")
                booking = Booking(
                    user_id=payload.userId,
                    event_id=payload.eventId,
                    quantity=payload.quantity,
                    total_amount=total,
                    coupon_id=payload.couponId,
                    status="CONFIRMED" if is_free else "PENDING",
                    idempotency_key=payload.idempotencyKey,
                    expires_at=None if is_free else now + timedelta(minutes=settings.booking_expire_minutes),
                )
                db.add(booking)
                db.flush()
                payment = Payment(
                    booking_id=booking.id,
                    user_id=payload.userId,
                    amount=total,
                    payment_method="FREE" if is_free else "VIETQR",
                    status="SUCCESS" if is_free else "PENDING",
                    idempotency_key=f"pay-b{booking.id}",
                )
                db.add(payment)
                db.commit()
            except IntegrityError as exc:
                db.rollback()
                existing_after = db.scalar(
                    select(Booking).where(
                        Booking.user_id == payload.userId,
                        Booking.idempotency_key == payload.idempotencyKey,
                    )
                )
                if existing_after:
                    if (
                        existing_after.event_id != payload.eventId
                        or existing_after.quantity != payload.quantity
                        or existing_after.coupon_id != payload.couponId
                    ):
                        raise HTTPException(
                            status_code=status.HTTP_409_CONFLICT,
                            detail="Idempotency key đã được sử dụng cho một yêu cầu khác",
                        ) from exc
                    return _attach_payment(db, existing_after)
                raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Xung đột tạo đơn đặt vé") from exc

            db.refresh(booking)
            return _attach_payment(db, booking)

    return run_with_deadlock_retry(db, _op)


def cancel_booking(db: Session, booking_id: int) -> BookingOut:
    expire_stale_bookings(db)

    def _op() -> BookingOut:
        with transaction_lock(db):
            booking = db.scalar(with_row_lock(select(Booking).where(Booking.id == booking_id), db))
            if not booking:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy đơn đặt vé")
            if booking.status != "PENDING":
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=f"Đơn đặt vé đang ở trạng thái {booking.status}, không thể hủy",
                )

            payments = db.scalars(
                with_row_lock(select(Payment).where(Payment.booking_id == booking.id), db)
            ).all()
            if any(p.status == "SUCCESS" for p in payments):
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Đơn đã thanh toán thành công, không thể tự hủy",
                )

            for p in payments:
                if p.status == "PENDING":
                    p.status = "FAILED"

            release_tickets(db, booking.event_id, hold_ref_for(booking.user_id, booking.idempotency_key))
            booking.status = "CANCELLED"
            db.commit()
            db.refresh(booking)
            return _attach_payment(db, booking)

    return run_with_deadlock_retry(db, _op)


def approve_booking(db: Session, booking_id: int) -> BookingOut:
    def _op() -> BookingOut:
        with transaction_lock(db):
            booking = db.scalar(with_row_lock(select(Booking).where(Booking.id == booking_id), db))
            if not booking:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy đơn đặt vé")
            if booking.status != "PENDING":
                raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Chỉ duyệt được đơn đang chờ")

            payment = db.scalar(
                with_row_lock(
                    select(Payment).where(Payment.booking_id == booking.id).order_by(Payment.id.desc()),
                    db,
                )
            )
            if not payment or payment.status != "SUCCESS":
                raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Đơn chưa thanh toán thành công")

            booking.status = "CONFIRMED"
            booking.expires_at = None
            db.commit()
            db.refresh(booking)
            return _attach_payment(db, booking)

    return run_with_deadlock_retry(db, _op)


def reject_booking(db: Session, booking_id: int) -> BookingOut:
    expire_stale_bookings(db)

    def _op() -> BookingOut:
        with transaction_lock(db):
            booking = db.scalar(with_row_lock(select(Booking).where(Booking.id == booking_id), db))
            if not booking:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy đơn đặt vé")
            if booking.status != "PENDING":
                raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Chỉ từ chối được đơn đang chờ")

            payments = db.scalars(
                with_row_lock(select(Payment).where(Payment.booking_id == booking.id), db)
            ).all()
            if any(p.status == "SUCCESS" for p in payments):
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Đơn đã thanh toán thành công, cần hoàn tiền trước khi hủy",
                )

            for p in payments:
                if p.status == "PENDING":
                    p.status = "FAILED"

            release_tickets(db, booking.event_id, hold_ref_for(booking.user_id, booking.idempotency_key))
            booking.status = "CANCELLED"
            db.commit()
            db.refresh(booking)
            return _attach_payment(db, booking)

    return run_with_deadlock_retry(db, _op)


def delete_booking(db: Session, booking_id: int) -> None:
    def _op() -> None:
        with transaction_lock(db):
            booking = db.scalar(with_row_lock(select(Booking).where(Booking.id == booking_id), db))
            if not booking:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy đơn đặt vé")
            if booking.status == "CONFIRMED":
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Không thể xóa đơn đã xác nhận",
                )

            payments = db.scalars(
                with_row_lock(select(Payment).where(Payment.booking_id == booking.id), db)
            ).all()
            if any(p.status == "SUCCESS" for p in payments):
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Không thể xóa đơn đã có giao dịch thanh toán thành công",
                )

            if booking.status == "PENDING":
                for p in payments:
                    if p.status == "PENDING":
                        p.status = "FAILED"
                release_tickets(db, booking.event_id, hold_ref_for(booking.user_id, booking.idempotency_key))

            db.execute(delete(Payment).where(Payment.booking_id == booking.id))
            db.execute(
                delete(TicketHold).where(
                    TicketHold.booking_ref == hold_ref_for(booking.user_id, booking.idempotency_key)
                )
            )
            db.delete(booking)
            db.commit()

    run_with_deadlock_retry(db, _op)
