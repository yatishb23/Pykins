"""Credential encryption using Fernet symmetric encryption."""

import json

from cryptography.fernet import Fernet
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
import base64

from pykins.config import settings


def _get_fernet() -> Fernet:
    """Derive a Fernet key from the configured encryption key."""
    kdf = PBKDF2HMAC(
        algorithm=hashes.SHA256(),
        length=32,
        salt=b"pykins_salt_v1",
        iterations=100_000,
    )
    key = base64.urlsafe_b64encode(kdf.derive(settings.ENCRYPTION_KEY.encode()))
    return Fernet(key)


def encrypt_data(data: dict) -> bytes:
    """Encrypt a dictionary as a Fernet-encrypted blob."""
    f = _get_fernet()
    json_bytes = json.dumps(data).encode("utf-8")
    return f.encrypt(json_bytes)


def decrypt_data(encrypted: bytes) -> dict:
    """Decrypt a Fernet-encrypted blob back into a dictionary."""
    f = _get_fernet()
    json_bytes = f.decrypt(encrypted)
    return json.loads(json_bytes.decode("utf-8"))
