from pydantic import BaseModel, ConfigDict, Field


class VenueIn(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    city: str | None = Field(default=None, max_length=100)
    address: str | None = Field(default=None, max_length=255)
    capacity: int | None = Field(default=None, ge=1)
    imageUrl: str | None = Field(default=None, max_length=500)


class VenueOut(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

    id: int
    name: str
    city: str | None = None
    address: str | None = None
    capacity: int | None = None
    imageUrl: str | None = Field(default=None, validation_alias="image_url")
