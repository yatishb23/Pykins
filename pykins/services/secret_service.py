from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from fastapi import HTTPException, status

from pykins.models.secret import Secret
from pykins.schemas.secret import SecretCreate, SecretUpdate
from pykins.security.encryption import encrypt_data


async def get_all_secrets(session: AsyncSession, user_id: int) -> list[Secret]:
    result = await session.execute(
        select(Secret).where(Secret.user_id == user_id).order_by(Secret.name)
    )
    return list(result.scalars().all())


async def get_secret(session: AsyncSession, secret_id: int, user_id: int) -> Secret:
    result = await session.execute(
        select(Secret).where(Secret.id == secret_id, Secret.user_id == user_id)
    )
    secret = result.scalar_one_or_none()
    if not secret:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Secret not found")
    return secret


async def create_secret(session: AsyncSession, data: SecretCreate, user_id: int) -> Secret:
    # Check if exists for this user
    result = await session.execute(
        select(Secret).where(Secret.name == data.name, Secret.user_id == user_id)
    )
    if result.scalars().first():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Secret with name '{data.name}' already exists"
        )
        
    value_encrypted = encrypt_data({"value": data.value})
    
    secret = Secret(
        user_id=user_id,
        name=data.name,
        description=data.description,
        value_encrypted=value_encrypted
    )
    session.add(secret)
    await session.commit()
    await session.refresh(secret)
    return secret


async def update_secret(session: AsyncSession, secret_id: int, data: SecretUpdate, user_id: int) -> Secret:
    secret = await get_secret(session, secret_id, user_id)
    
    if data.description is not None:
        secret.description = data.description
        
    if data.value is not None:
        secret.value_encrypted = encrypt_data({"value": data.value})
        
    await session.commit()
    await session.refresh(secret)
    return secret


async def delete_secret(session: AsyncSession, secret_id: int, user_id: int) -> None:
    secret = await get_secret(session, secret_id, user_id)
    await session.delete(secret)
    await session.commit()
