import bcrypt
import jwt
import logging
from datetime import datetime, timedelta, timezone
from typing import Optional, Dict, Any
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

from ..config import (
    JWT_SECRET_KEY,
    JWT_ALGORITHM,
    ACCESS_TOKEN_EXPIRE_MINUTES
)

logger = logging.getLogger(__name__)

security_bearer = HTTPBearer(auto_error=False)


def get_password_hash(password: str) -> str:
    """Generate secure bcrypt password hash."""
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify plain password against hashed password."""
    try:
        if not plain_password or not hashed_password:
            return False
        return bcrypt.checkpw(plain_password.encode("utf-8"), hashed_password.encode("utf-8"))
    except Exception as e:
        logger.debug(f"[Security] verify_password failed: {e}")
        return False


def create_access_token(data: Dict[str, Any], expires_delta: Optional[timedelta] = None) -> str:
    """Create a signed JWT access token."""
    to_encode = data.copy()
    now = datetime.now(timezone.utc)
    if expires_delta:
        expire = now + expires_delta
    else:
        expire = now + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({
        "exp": expire,
        "iat": now
    })
    return jwt.encode(to_encode, JWT_SECRET_KEY, algorithm=JWT_ALGORITHM)


def decode_access_token(token: str) -> Optional[Dict[str, Any]]:
    """Decode and validate a local JWT access token."""
    try:
        payload = jwt.decode(token, JWT_SECRET_KEY, algorithms=[JWT_ALGORITHM])
        return payload
    except jwt.ExpiredSignatureError:
        logger.debug("[Security] Access token signature has expired.")
        return None
    except jwt.PyJWTError as e:
        logger.debug(f"[Security] JWT decode failed: {e}")
        return None


async def get_current_user(credentials: Optional[HTTPAuthorizationCredentials] = Depends(security_bearer)) -> Dict[str, Any]:
    """
    FastAPI Dependency to enforce JWT authentication.
    Validates local JWT tokens as well as Supabase access tokens.
    Raises 401 Unauthorized if token is missing, invalid, or expired.
    """
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Please provide a valid Bearer token.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = credentials.credentials

    # 1. First attempt to decode with local JWT secret
    payload = decode_access_token(token)
    if payload:
        user_id = payload.get("sub") or payload.get("user_id")
        if user_id:
            email = payload.get("email", "")
            role = payload.get("role") or ("admin" if email == "admin517@gmail.com" else "user")
            return {
                "id": str(user_id),
                "email": email,
                "username": payload.get("username"),
                "full_name": payload.get("full_name"),
                "role": role,
                "provider": payload.get("provider", "local")
            }

    # 2. If local decode fails, check if it is a Supabase Auth access token
    from ..services.auth_service import verify_supabase_token
    supabase_user = verify_supabase_token(token)
    if supabase_user:
        if supabase_user.get("email") == "admin517@gmail.com":
            supabase_user["role"] = "admin"
        elif "role" not in supabase_user:
            supabase_user["role"] = "user"
        return supabase_user

    # 3. Token is neither valid local JWT nor valid Supabase token
    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or expired token. Please sign in again.",
        headers={"WWW-Authenticate": "Bearer"},
    )
