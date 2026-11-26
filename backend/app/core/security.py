"""Security and Cryptography Utilities for Authentication."""
import hashlib
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional, Dict, Any
import bcrypt
import jwt

try:
    from backend.app.core.config import settings
except ImportError:
    from app.core.config import settings

ALGORITHM = "HS256"
# Default to 15 minutes for access tokens
DEFAULT_ACCESS_TOKEN_EXPIRE_MINUTES = 15


def hash_password(password: str) -> str:
    """Hash plaintext password using bcrypt with salt."""
    salt = bcrypt.gensalt(rounds=12)
    hashed = bcrypt.hashpw(password.encode("utf-8"), salt)
    return hashed.decode("utf-8")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify plaintext password against bcrypt hash safely."""
    try:
        return bcrypt.checkpw(
            plain_password.encode("utf-8"),
            hashed_password.encode("utf-8")
        )
    except Exception:
        return False


def create_access_token(
    data: Dict[str, Any],
    expires_delta: Optional[timedelta] = None
) -> tuple[str, int]:
    """Create short-lived JWT access token (15 mins by default).
    Returns (token_str, expires_in_seconds).
    """
    to_encode = data.copy()
    now = datetime.now(timezone.utc)
    if expires_delta:
        expire = now + expires_delta
        expires_in = int(expires_delta.total_seconds())
    else:
        minutes = getattr(settings, "ACCESS_TOKEN_EXPIRE_MINUTES", DEFAULT_ACCESS_TOKEN_EXPIRE_MINUTES)
        # Cap at 15 minutes as per security requirements
        minutes = min(minutes, 15)
        expire = now + timedelta(minutes=minutes)
        expires_in = minutes * 60

    to_encode.update({
        "exp": expire,
        "iat": now,
        "jti": secrets.token_hex(16),
    })

    encoded_jwt = jwt.encode(to_encode, settings.SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt, expires_in


def decode_access_token(token: str) -> Dict[str, Any]:
    """Decode and validate JWT access token signature and expiration.
    Raises jwt.PyJWTError on invalid or expired token.
    """
    return jwt.decode(token, settings.SECRET_KEY, algorithms=[ALGORITHM])


def generate_refresh_token() -> str:
    """Generate high-entropy cryptographically secure refresh token string."""
    return secrets.token_urlsafe(64)


def hash_token(token: str) -> str:
    """Generate SHA-256 hash of refresh token for safe, constant-time database lookup."""
    return hashlib.sha256(token.encode("utf-8")).hexdigest()
