from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user, require_admin
from app.modules.auth.models import User
from app.modules.bookings.models import Booking
from app.modules.coupons.models import Coupon
from app.modules.coupons.schemas import CouponIn, CouponOut

router = APIRouter(prefix="/coupons", tags=["coupons"])


@router.get("", response_model=list[CouponOut], dependencies=[Depends(require_admin)])
def list_coupons(
    db: Annotated[Session, Depends(get_db)],
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
):
    rows = db.scalars(select(Coupon).order_by(Coupon.id).offset(offset).limit(limit)).all()
    return [CouponOut.model_validate(r) for r in rows]


@router.get("/validate", response_model=CouponOut)
def validate_coupon(
    code: Annotated[str, Query(min_length=1, max_length=40)],
    _current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    normalized = code.strip().upper()
    coupon = db.scalar(select(Coupon).where(Coupon.code == normalized, Coupon.active.is_(True)))
    if not coupon:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Mã giảm giá không hợp lệ hoặc đã ngừng áp dụng",
        )
    return CouponOut.model_validate(coupon)


@router.post("", response_model=CouponOut, status_code=status.HTTP_201_CREATED, dependencies=[Depends(require_admin)])
def create_coupon(payload: CouponIn, db: Annotated[Session, Depends(get_db)]):
    code = payload.code.strip().upper()
    existing = db.scalar(select(Coupon).where(Coupon.code == code))
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Mã giảm giá đã tồn tại")
    coupon = Coupon(code=code, discount_percent=payload.discountPercent, active=payload.active)
    db.add(coupon)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Mã giảm giá đã tồn tại") from exc
    db.refresh(coupon)
    return CouponOut.model_validate(coupon)


@router.delete("/{coupon_id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(require_admin)])
def delete_coupon(coupon_id: int, db: Annotated[Session, Depends(get_db)]):
    coupon = db.get(Coupon, coupon_id)
    if not coupon:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy mã giảm giá")

    booking_count = db.scalar(select(func.count(Booking.id)).where(Booking.coupon_id == coupon_id)) or 0
    if booking_count > 0:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Không thể xóa mã giảm giá đã được sử dụng trong đơn đặt vé",
        )

    db.delete(coupon)
    db.commit()
