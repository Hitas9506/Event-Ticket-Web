from pydantic import BaseModel, ConfigDict, Field


class RegisterRequest(BaseModel):
    fullName: str = Field(min_length=2, max_length=120)
    email: str = Field(min_length=5, max_length=160)
    phone: str | None = Field(default=None, max_length=30)
    password: str = Field(min_length=6, max_length=128)


class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=160)
    password: str = Field(min_length=1, max_length=128)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

    id: int
    fullName: str = Field(validation_alias="full_name")
    email: str
    phone: str | None = None
    role: str


class AuthResponse(BaseModel):
    accessToken: str
    user: UserOut
