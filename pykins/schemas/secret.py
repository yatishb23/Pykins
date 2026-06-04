from datetime import datetime
from pydantic import BaseModel, Field


class SecretBase(BaseModel):
    name: str = Field(..., max_length=100)
    description: str | None = None


class SecretCreate(SecretBase):
    value: str = Field(..., description="The plaintext secret value to encrypt")


class SecretUpdate(BaseModel):
    description: str | None = None
    value: str | None = Field(None, description="New plaintext secret value to encrypt")


class SecretRead(SecretBase):
    id: int
    user_id: int
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
