from datetime import datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field


class PaymentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    booking_id: int
    user_id: int
    amount: float
    payment_method: str
    status: str
    provider_tx_id: str | None = None
    user_reported_transfer_at: datetime | None = None


class PaymentStats(BaseModel):
    total: int
    pending: int
    success: int
    failed: int
    revenue: float


class WebhookIn(BaseModel):
    status: Literal["SUCCESS", "FAILED"]
    transactionId: str = Field(min_length=3, max_length=128)
    amount: float = Field(ge=0)
    accountNo: str = Field(min_length=1, max_length=64)


class SimulatePaymentIn(BaseModel):
    status: Literal["SUCCESS", "FAILED"]


class PaymentAnomalyOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    payment_id: int | None = None
    booking_id: int | None = None
    user_id: int | None = None
    provider_tx_id: str | None = None
    amount: float
    webhook_status: str
    payment_status_at_time: str
    booking_status_at_time: str | None = None
    reason: str
    resolved: bool
    resolved_by: int | None = None
    resolved_at: datetime | None = None
    resolution_note: str | None = None
    created_at: datetime


class AnomalyResolveIn(BaseModel):
    note: str = Field(min_length=1, max_length=500)
