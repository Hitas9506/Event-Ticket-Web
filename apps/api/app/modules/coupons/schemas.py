from pydantic import BaseModel, ConfigDict, Field


class CouponIn(BaseModel):
    code: str = Field(min_length=2, max_length=40)
    discountPercent: int = Field(ge=1, le=100)
    active: bool = True


class CouponOut(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

    id: int
    code: str
    discountPercent: int = Field(validation_alias="discount_percent")
    active: bool
