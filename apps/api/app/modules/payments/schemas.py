from datetime import datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict


class PaymentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    booking_id: int
    user_id: int
    amount: float
    payment_method: str
    status: str


class PaymentStats(BaseModel):
    total: int
    pending: int
    success: int
    failed: int
    revenue: float


class WebhookIn(BaseModel):
    status: Literal["SUCCESS", "FAILED"]
    secret: str | None = None


class PaymentAnomalyOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    payment_id: int | None = None
    booking_id: int | None = None
    user_id: int | None = None
    amount: float
    webhook_status: str
    payment_status_at_time: str
    booking_status_at_time: str | None = None
    reason: str
    resolved: bool
    created_at: datetime
