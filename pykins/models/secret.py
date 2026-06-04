from datetime import datetime, timezone

from sqlalchemy import Column, Integer, String, LargeBinary, DateTime, ForeignKey, UniqueConstraint

from pykins.database import Base


class Secret(Base):
    """Database model for storing encrypted secrets."""
    __tablename__ = "secrets"
    __table_args__ = (UniqueConstraint("user_id", "name", name="uix_user_secret_name"),)

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    name = Column(String, index=True, nullable=False)
    description = Column(String, nullable=True)
    value_encrypted = Column(LargeBinary, nullable=False)
    
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))
