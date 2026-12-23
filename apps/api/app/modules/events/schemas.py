from datetime import datetime, timezone
from typing import Annotated
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator, model_validator


def _normalize_dt(value: datetime | str | None) -> datetime | None:
    if value is None or value == "":
        return None
    if isinstance(value, str):
        cleaned = value.strip()
        if " " in cleaned and "T" not in cleaned:
            cleaned = cleaned.replace(" ", "T", 1)
        try:
            dt = datetime.fromisoformat(cleaned)
        except ValueError as exc:
            raise ValueError("Ngày giờ phải đúng định dạng ISO-8601 (VD: 2027-01-15T19:30:00+07:00)") from exc
    elif isinstance(value, datetime):
        dt = value
    else:
        raise ValueError("Định dạng ngày giờ không hợp lệ")

    if dt.tzinfo is None:
        raise ValueError("Ngày giờ bắt buộc phải có múi giờ (VD: Z hoặc +07:00)")
    return dt.astimezone(timezone.utc)


class EventIn(BaseModel):
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=255)]
    ticketPrice: float = Field(ge=0, le=9999999999.99)
    venueId: int | None = Field(default=None, gt=0)
    location: Annotated[str, StringConstraints(strip_whitespace=True, max_length=255)] = ""
    startAt: datetime | None = None
    endAt: datetime | None = None
    totalTickets: int = Field(default=100, ge=1)
    status: str = Field(default="OPEN", pattern="^(OPEN|CLOSED)$")
    description: Annotated[str, StringConstraints(strip_whitespace=True, max_length=10000)] = ""
    imageUrl: Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)] | None = None
    category: Annotated[str, StringConstraints(strip_whitespace=True, max_length=80)] | None = None

    @field_validator("startAt", "endAt", mode="before")
    @classmethod
    def parse_datetime_field(cls, v):
        return _normalize_dt(v)

    @model_validator(mode="after")
    def validate_date_range(self):
        if self.startAt is not None and self.endAt is not None and self.endAt <= self.startAt:
            raise ValueError("Thời gian kết thúc phải sau thời gian bắt đầu")
        return self


class EventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

    id: int
    title: str
    location: str
    ticketPrice: float = Field(validation_alias="ticket_price")
    description: str
    venueId: int | None = Field(default=None, validation_alias="venue_id")
    startAt: datetime | None = Field(default=None, validation_alias="start_at")
    endAt: datetime | None = Field(default=None, validation_alias="end_at")
    totalTickets: int = Field(validation_alias="total_tickets")
    availableTickets: int = Field(validation_alias="available_tickets")
    status: str
    imageUrl: str | None = Field(default=None, validation_alias="image_url")
    category: str | None = None
