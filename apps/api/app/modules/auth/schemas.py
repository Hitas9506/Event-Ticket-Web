from typing import Annotated
from pydantic import BaseModel, ConfigDict, EmailStr, Field, StringConstraints


StrippedFullName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=120)]
StrippedPhone = Annotated[str, StringConstraints(strip_whitespace=True, max_length=30)]


class RegisterRequest(BaseModel):
    fullName: StrippedFullName
    email: EmailStr = Field(max_length=160)
    phone: StrippedPhone | None = None
    password: str = Field(min_length=6, max_length=128)


class LoginRequest(BaseModel):
    email: EmailStr = Field(max_length=160)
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
