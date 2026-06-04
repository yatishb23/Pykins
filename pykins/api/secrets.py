from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from pykins.database import get_db
from pykins.models.user import User
from pykins.api.auth import get_current_user
from pykins.schemas.secret import SecretCreate, SecretRead, SecretUpdate
from pykins.services import secret_service

router = APIRouter(prefix="/api/secrets", tags=["secrets"])


@router.get("", response_model=list[SecretRead])
async def list_secrets(
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """List all secrets for the current user."""
    return await secret_service.get_all_secrets(session, current_user.id)


@router.post("", response_model=SecretRead, status_code=status.HTTP_201_CREATED)
async def create_secret(
    data: SecretCreate,
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Create a new secret for the current user."""
    return await secret_service.create_secret(session, data, current_user.id)


@router.get("/{secret_id}", response_model=SecretRead)
async def get_secret(
    secret_id: int,
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Get a secret by ID."""
    return await secret_service.get_secret(session, secret_id, current_user.id)


@router.put("/{secret_id}", response_model=SecretRead)
async def update_secret(
    secret_id: int,
    data: SecretUpdate,
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Update a secret's description or value."""
    return await secret_service.update_secret(session, secret_id, data, current_user.id)


@router.delete("/{secret_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_secret(
    secret_id: int,
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Delete a secret."""
    await secret_service.delete_secret(session, secret_id, current_user.id)
