from typing import Annotated
from pydantic import BaseModel, ConfigDict, Field, StringConstraints


class VenueIn(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=200)]
    city: Annotated[str, StringConstraints(strip_whitespace=True, max_length=100)] | None = None
    address: Annotated[str, StringConstraints(strip_whitespace=True, max_length=255)] | None = None
    capacity: int | None = Field(default=None, ge=1)
    imageUrl: Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)] | None = None


class VenueOut(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

    id: int
    name: str
    city: str | None = None
    address: str | None = None
    capacity: int | None = None
    imageUrl: str | None = Field(default=None, validation_alias="image_url")
