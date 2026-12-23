from typing import Annotated
from pydantic import BaseModel, ConfigDict, Field, StringConstraints


StrippedCouponCode = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=40)]


class CouponIn(BaseModel):
    code: StrippedCouponCode
    discountPercent: int = Field(ge=1, le=100)
    active: bool = True


class CouponOut(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

    id: int
    code: str
    discountPercent: int = Field(validation_alias="discount_percent")
    active: bool
