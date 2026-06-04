"""Authentication service — user management and token operations."""

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from pykins.models.user import User, UserRole
from pykins.schemas.user import UserCreate
from pykins.security.auth import (
    create_access_token,
    decode_access_token,
    generate_api_token,
    hash_password,
    verify_password,
)


async def register_user(session: AsyncSession, data: UserCreate) -> User:
    """Register a new user."""
    # Check for duplicate username
    existing = await session.execute(select(User).where(User.username == data.username))
    if existing.scalar_one_or_none():
        raise ValueError(f"Username '{data.username}' already taken")

    # Check for duplicate email
    existing = await session.execute(select(User).where(User.email == data.email))
    if existing.scalar_one_or_none():
        raise ValueError(f"Email '{data.email}' already registered")

    user = User(
        username=data.username,
        email=data.email,
        hashed_password=hash_password(data.password),
    )
    session.add(user)
    await session.flush()
    await session.refresh(user)
    return user


async def authenticate_user(
    session: AsyncSession, username: str, password: str
) -> User | None:
    """Authenticate a user by username and password."""
    result = await session.execute(select(User).where(User.username == username))
    user = result.scalar_one_or_none()
    if not user or not verify_password(password, user.hashed_password):
        return None
    return user


async def get_user_by_username(session: AsyncSession, username: str) -> User | None:
    """Get a user by username."""
    result = await session.execute(select(User).where(User.username == username))
    return result.scalar_one_or_none()


async def get_user_by_api_token(session: AsyncSession, token: str) -> User | None:
    """Get a user by API token."""
    result = await session.execute(select(User).where(User.api_token == token))
    return result.scalar_one_or_none()


async def get_user_by_id(session: AsyncSession, user_id: int) -> User | None:
    """Get a user by ID."""
    return await session.get(User, user_id)


async def create_api_token(session: AsyncSession, user_id: int) -> str:
    """Generate and save a new API token for a user."""
    user = await session.get(User, user_id)
    if not user:
        raise ValueError("User not found")
    user.api_token = generate_api_token()
    await session.flush()
    return user.api_token


async def create_default_admin(session: AsyncSession, username: str, password: str, email: str) -> User | None:
    """Create the default admin user if it doesn't exist."""
    existing = await session.execute(select(User).where(User.username == username))
    if existing.scalar_one_or_none():
        return None

    user = User(
        username=username,
        email=email,
        hashed_password=hash_password(password),
        role=UserRole.ADMIN,
    )
    session.add(user)
    await session.flush()
    await session.refresh(user)
    return user


def create_token_for_user(user: User) -> str:
    """Create a JWT access token for a user."""
    return create_access_token(
        data={"sub": user.username, "role": user.role.value, "user_id": user.id}
    )
