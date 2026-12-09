from pydantic import EmailStr, Field

from schemas.common import StrictModel


class Credentials(StrictModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class Verify(StrictModel):
    email: EmailStr
    code: str = Field(pattern=r"^\d{6}$")


class ResetRequest(StrictModel):
    email: EmailStr


class ResetPassword(StrictModel):
    token: str = Field(pattern=r"^[A-Za-z0-9_-]{43}$")
    password: str = Field(min_length=8, max_length=128)
