"""User and authentication schemas."""

from datetime import datetime

from pydantic import BaseModel, EmailStr, Field

from pykins.models.user import UserRole


class UserCreate(BaseModel):
    """Schema for registering a new user."""
    username: str = Field(..., min_length=3, max_length=100)
    email: str = Field(..., min_length=5, max_length=255)
    password: str = Field(..., min_length=6, max_length=128)


class UserLogin(BaseModel):
    """Schema for user login."""
    username: str
    password: str


class UserResponse(BaseModel):
    """Schema for user API responses."""
    id: int
    username: str
    email: str
    role: UserRole
    is_active: bool
    api_token: str | None
    created_at: datetime

    model_config = {"from_attributes": True}


class TokenResponse(BaseModel):
    """JWT token response after login."""
    access_token: str
    token_type: str = "bearer"
    user: UserResponse
