from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field

from app.modules.payments.schemas import PaymentOut


class BookingCreate(BaseModel):
    userId: int = Field(gt=0)
    eventId: int = Field(gt=0)
    quantity: int = Field(gt=0, le=50)
    couponId: int | None = None
    idempotencyKey: str = Field(min_length=4, max_length=128)


class BookingUpdate(BaseModel):
    status: str = Field(pattern="^CANCELLED$")


class BookingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

    id: int
    userId: int = Field(validation_alias="user_id")
    eventId: int = Field(validation_alias="event_id")
    quantity: int
    totalAmount: float = Field(validation_alias="total_amount")
    couponId: int | None = Field(default=None, validation_alias="coupon_id")
    status: str
    expiresAt: datetime | None = Field(default=None, validation_alias="expires_at")
    createdAt: datetime | None = Field(default=None, validation_alias="created_at")
    payment: PaymentOut | None = None
