"""Authentication API router — login, register, and token management."""

from fastapi import APIRouter, Depends, HTTPException, Header
from sqlalchemy.ext.asyncio import AsyncSession

from pykins.database import get_db
from pykins.models.user import User
from pykins.schemas.user import UserCreate, UserLogin, UserResponse, TokenResponse
from pykins.security.auth import decode_access_token
from pykins.services import auth_service

router = APIRouter(prefix="/api/auth", tags=["auth"])


async def get_current_user(
    authorization: str | None = Header(None),
    x_api_key: str | None = Header(None),
    db: AsyncSession = Depends(get_db),
) -> User:
    """
    FastAPI dependency that extracts and validates the current user.

    Supports:
    - Bearer token (JWT) via Authorization header
    - API key via X-API-Key header
    """
    # Try JWT first
    if authorization and authorization.startswith("Bearer "):
        token = authorization[7:]
        payload = decode_access_token(token)
        if payload and "sub" in payload:
            user = await auth_service.get_user_by_username(db, payload["sub"])
            if user and user.is_active:
                return user

    # Try API key
    if x_api_key:
        user = await auth_service.get_user_by_api_token(db, x_api_key)
        if user and user.is_active:
            return user

    raise HTTPException(status_code=401, detail="Not authenticated")


async def get_optional_user(
    authorization: str | None = Header(None),
    x_api_key: str | None = Header(None),
    db: AsyncSession = Depends(get_db),
) -> User | None:
    """Optional auth — returns None if not authenticated instead of raising."""
    try:
        return await get_current_user(authorization, x_api_key, db)
    except HTTPException:
        return None


@router.post("/register", response_model=UserResponse, status_code=201)
async def register(data: UserCreate, db: AsyncSession = Depends(get_db)):
    """Register a new user account."""
    try:
        user = await auth_service.register_user(db, data)
        return UserResponse.model_validate(user)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/login", response_model=TokenResponse)
async def login(data: UserLogin, db: AsyncSession = Depends(get_db)):
    """Authenticate and receive a JWT token."""
    user = await auth_service.authenticate_user(db, data.username, data.password)
    if not user:
        raise HTTPException(status_code=401, detail="Invalid username or password")

    token = auth_service.create_token_for_user(user)
    return TokenResponse(
        access_token=token,
        user=UserResponse.model_validate(user),
    )


@router.get("/me", response_model=UserResponse)
async def get_me(user: User = Depends(get_current_user)):
    """Get the currently authenticated user."""
    return UserResponse.model_validate(user)


@router.post("/api-token")
async def generate_api_token(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Generate a new API token for the current user."""
    token = await auth_service.create_api_token(db, user.id)
    return {"api_token": token}
