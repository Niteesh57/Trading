from pydantic import BaseModel, Field, field_validator
from typing import Optional
import re

class UserRegisterRequest(BaseModel):
    email: str = Field(..., description="User email address")
    username: str = Field(..., min_length=3, max_length=50, description="Unique username")
    password: str = Field(..., min_length=6, description="Password (at least 6 characters)")
    full_name: Optional[str] = Field(None, max_length=100, description="Optional full display name")

    @field_validator("email")
    @classmethod
    def validate_email_format(cls, v: str) -> str:
        v = v.strip().lower()
        pattern = r"^[\w\.\+\-]+@[a-zA-Z0-9\.\-]+\.[a-zA-Z]{2,}$"
        if not re.match(pattern, v):
            raise ValueError("Invalid email format")
        return v

    @field_validator("username")
    @classmethod
    def validate_username(cls, v: str) -> str:
        clean = v.strip()
        if not re.match(r"^[a-zA-Z0-9_\-\.]+$", clean):
            raise ValueError("Username can only contain alphanumeric characters, underscores, dashes, and periods")
        return clean


class UserLoginRequest(BaseModel):
    identifier: str = Field(..., description="Email address or username")
    password: str = Field(..., description="Account password")


class UserPasswordChangeRequest(BaseModel):
    old_password: Optional[str] = Field(None, description="Current password")
    current_password: Optional[str] = Field(None, description="Current password alias")
    new_password: str = Field(..., min_length=6, description="New password (minimum 6 characters)")

    def get_current_password(self) -> str:
        pwd = self.current_password or self.old_password
        if not pwd:
            raise ValueError("Current password must be provided.")
        return pwd


class UserResponse(BaseModel):
    id: str
    username: str
    email: str
    full_name: Optional[str] = None
    created_at: Optional[str] = None
    is_active: bool = True
    provider: Optional[str] = "local"
    role: Optional[str] = "user"
    plan: Optional[str] = "free"


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int = 86400  # 24 hours in seconds
    user: UserResponse
