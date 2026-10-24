import logging
from typing import Optional, Dict, Any
from fastapi import HTTPException, status

from ..models.user_model import (
    UserRegisterRequest,
    UserLoginRequest,
    UserPasswordChangeRequest,
    UserResponse,
    TokenResponse
)
from ..repositories import user_repository as repo
from ..core.security import (
    get_password_hash,
    verify_password,
    create_access_token
)
from ..db.database import get_supabase

logger = logging.getLogger(__name__)


def verify_supabase_token(token: str) -> Optional[Dict[str, Any]]:
    """Verify access token against Supabase Auth API if available."""
    try:
        sb = get_supabase()
        if not sb:
            return None
        user_res = sb.auth.get_user(token)
        if user_res and user_res.user:
            u = user_res.user
            return {
                "id": str(u.id),
                "email": u.email,
                "username": (u.user_metadata or {}).get("username") or (u.email.split("@")[0] if u.email else "user"),
                "full_name": (u.user_metadata or {}).get("full_name"),
                "provider": "supabase"
            }
    except Exception as e:
        logger.debug(f"[AuthService] Supabase token verification failed: {e}")
    return None


def register_user(req: UserRegisterRequest) -> TokenResponse:
    """
    Register a new user:
    1. Validates uniqueness of email and username.
    2. Registers in Supabase Auth if cloud is available.
    3. Persists user in local database repository with salted bcrypt hash.
    4. Generates and returns JWT token and profile.
    """
    # Check existing email in local database
    existing_email = repo.get_user_by_email(req.email)
    if existing_email:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists."
        )

    # Check existing username in local database
    existing_username = repo.get_user_by_username(req.username)
    if existing_username:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This username is already taken. Please choose another."
        )

    # Try registering with Supabase Auth in cloud
    sb = get_supabase()
    supabase_token = None
    if sb:
        try:
            sb_res = sb.auth.sign_up({
                "email": req.email,
                "password": req.password,
                "options": {
                    "data": {
                        "username": req.username,
                        "full_name": req.full_name
                    }
                }
            })
            if sb_res and sb_res.session and sb_res.session.access_token:
                supabase_token = sb_res.session.access_token
                logger.info(f"[AuthService] Registered user {req.email} in Supabase cloud.")
        except Exception as e:
            logger.warning(f"[AuthService] Supabase sign_up warning: {e}. Proceeding with local registration.")

    # Create local user record with salted bcrypt hash
    password_hash = get_password_hash(req.password)
    user_data = repo.create_user(
        username=req.username,
        email=req.email,
        password_hash=password_hash,
        full_name=req.full_name
    )

    role = "admin" if req.email == "admin517@gmail.com" else "user"
    user_resp = UserResponse(
        id=user_data["id"],
        username=user_data["username"],
        email=user_data["email"],
        full_name=user_data["full_name"],
        created_at=user_data["created_at"],
        is_active=True,
        provider="supabase" if supabase_token else "local",
        role=role
    )

    # Issue access token
    access_token = supabase_token or create_access_token({
        "sub": user_data["id"],
        "user_id": user_data["id"],
        "email": user_data["email"],
        "username": user_data["username"],
        "full_name": user_data["full_name"],
        "role": role,
        "provider": "local"
    })

    return TokenResponse(
        access_token=access_token,
        token_type="bearer",
        expires_in=86400,
        user=user_resp
    )


def authenticate_user(req: UserLoginRequest) -> TokenResponse:
    """
    Authenticate user:
    1. Checks credentials against local repository (salted bcrypt).
    2. Also attempts Supabase Auth if applicable.
    3. Issues JWT access token upon successful verification.
    """
    user_record = repo.get_user_by_identifier(req.identifier)
    
    # Check if local user exists and password matches
    if user_record and verify_password(req.password, user_record["password_hash"]):
        role = user_record.get("role") or ("admin" if user_record.get("email") == "admin517@gmail.com" else "user")
        user_resp = UserResponse(
            id=user_record["id"],
            username=user_record["username"],
            email=user_record["email"],
            full_name=user_record.get("full_name"),
            created_at=user_record.get("created_at"),
            is_active=bool(user_record.get("is_active", 1)),
            provider="local",
            role=role
        )
        access_token = create_access_token({
            "sub": user_record["id"],
            "user_id": user_record["id"],
            "email": user_record["email"],
            "username": user_record["username"],
            "full_name": user_record.get("full_name"),
            "role": role,
            "provider": "local"
        })
        return TokenResponse(
            access_token=access_token,
            token_type="bearer",
            expires_in=86400,
            user=user_resp
        )

    # If local check didn't match, attempt Supabase Auth (e.g. if created directly in Supabase)
    sb = get_supabase()
    if sb and "@" in req.identifier:
        try:
            res = sb.auth.sign_in_with_password({
                "email": req.identifier.strip().lower(),
                "password": req.password
            })
            if res and res.user and res.session:
                u = res.user
                username = (u.user_metadata or {}).get("username") or u.email.split("@")[0]
                full_name = (u.user_metadata or {}).get("full_name")
                role = "admin" if (u.email == "admin517@gmail.com" or (u.app_metadata or {}).get("role") == "admin") else "user"
                
                # Sync into local repository so future queries are instant
                if not user_record:
                    pwd_hash = get_password_hash(req.password)
                    try:
                        repo.create_user(username, u.email, pwd_hash, full_name)
                    except Exception:
                        pass

                user_resp = UserResponse(
                    id=str(u.id),
                    username=username,
                    email=u.email,
                    full_name=full_name,
                    is_active=True,
                    provider="supabase",
                    role=role
                )
                return TokenResponse(
                    access_token=res.session.access_token,
                    token_type="bearer",
                    expires_in=res.session.expires_in or 86400,
                    user=user_resp
                )
        except Exception as e:
            logger.debug(f"[AuthService] Supabase sign_in attempt: {e}")

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Incorrect email/username or password. Please try again."
    )


def change_user_password(user_id: str, req: UserPasswordChangeRequest) -> bool:
    """Change user password after verifying current password."""
    user = repo.get_user_by_id(user_id)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User account not found."
        )

    current_pwd = req.get_current_password()
    if not verify_password(current_pwd, user["password_hash"]):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Incorrect current password."
        )

    new_hash = get_password_hash(req.new_password)
    repo.update_password(user_id, new_hash)

    # Also update in Supabase Auth if client is available
    sb = get_supabase()
    if sb:
        try:
            sb.auth.update_user({"password": req.new_password})
        except Exception as e:
            logger.debug(f"[AuthService] Supabase password update sync: {e}")

    return True


def get_user_profile(user_id: str) -> UserResponse:
    """Fetch current user profile."""
    user = repo.get_user_by_id(user_id)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User account not found."
        )
    role = user.get("role") or ("admin" if user.get("email") == "admin517@gmail.com" else "user")
    return UserResponse(
        id=user["id"],
        username=user["username"],
        email=user["email"],
        full_name=user.get("full_name"),
        created_at=user.get("created_at"),
        is_active=bool(user.get("is_active", 1)),
        provider="local",
        role=role
    )
