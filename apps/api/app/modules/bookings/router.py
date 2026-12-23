from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user, require_admin
from app.modules.auth.models import User
from app.modules.bookings import service
from app.modules.bookings.models import Booking
from app.modules.bookings.schemas import BookingCreate, BookingOut, BookingUpdate

router = APIRouter(prefix="/bookings", tags=["bookings"])


@router.get("", response_model=list[BookingOut])
def list_bookings(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    userId: int | None = Query(default=None),
    eventId: int | None = Query(default=None),
    booking_status: str | None = Query(default=None, alias="status"),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
):
    service.expire_stale_bookings(db, event_id=eventId)

    stmt = select(Booking).order_by(Booking.created_at.desc())
    if current_user.role != "ADMIN":
        stmt = stmt.where(Booking.user_id == current_user.id)
    elif userId is not None:
        stmt = stmt.where(Booking.user_id == userId)

    if eventId is not None:
        stmt = stmt.where(Booking.event_id == eventId)
    if booking_status is not None:
        stmt = stmt.where(Booking.status == booking_status)

    rows = db.scalars(stmt.offset(offset).limit(limit)).all()
    return service._attach_payments_bulk(db, rows)


@router.get("/{booking_id}", response_model=BookingOut)
def get_booking(
    booking_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    service.expire_stale_bookings(db)
    booking = db.get(Booking, booking_id)
    if not booking:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy đơn đặt vé")
    if current_user.role != "ADMIN" and booking.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Không phải vé của bạn")
    return service._attach_payment(db, booking)


@router.post("", response_model=BookingOut, status_code=status.HTTP_201_CREATED)
def create_booking(
    payload: BookingCreate,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    if current_user.role != "ADMIN" and payload.userId != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Không được đặt vé hộ người khác")
    return service.create_booking(db, payload)


@router.put("/{booking_id}", response_model=BookingOut)
def update_booking(
    booking_id: int,
    _payload: BookingUpdate,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    booking = db.get(Booking, booking_id)
    if not booking:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy đơn đặt vé")
    if current_user.role != "ADMIN" and booking.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Không phải vé của bạn")
    return service.cancel_booking(db, booking_id)


@router.post("/{booking_id}/approve", response_model=BookingOut, dependencies=[Depends(require_admin)])
def approve_booking(booking_id: int, db: Annotated[Session, Depends(get_db)]):
    return service.approve_booking(db, booking_id)


@router.post("/{booking_id}/reject", response_model=BookingOut, dependencies=[Depends(require_admin)])
def reject_booking(booking_id: int, db: Annotated[Session, Depends(get_db)]):
    return service.reject_booking(db, booking_id)


@router.delete("/{booking_id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(require_admin)])
def delete_booking(booking_id: int, db: Annotated[Session, Depends(get_db)]):
    service.delete_booking(db, booking_id)
