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

logger = logging.getLogger(__name__)


def register_user(req: UserRegisterRequest) -> TokenResponse:
    """
    Register a new user:
    1. Validates uniqueness of email and username.
    2. Persists the user with a salted bcrypt hash.
    3. Generates and returns JWT token and profile.
    """
    existing_email = repo.get_user_by_email(req.email)
    if existing_email:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists."
        )

    existing_username = repo.get_user_by_username(req.username)
    if existing_username:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This username is already taken. Please choose another."
        )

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
        provider="local",
        role=role,
        plan="premium" if role == "admin" else "free"
    )

    access_token = create_access_token({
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


def _plan_for(user: dict, role: str) -> str:
    """Admins always have premium; everyone else has the plan stored on their account (default free)."""
    return "premium" if role == "admin" else (user.get("plan") or "free")


def authenticate_user(req: UserLoginRequest) -> TokenResponse:
    """
    Authenticate user:
    1. Checks credentials against the users table (salted bcrypt).
    2. Issues JWT access token upon successful verification.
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
            role=role,
            plan=_plan_for(user_record, role)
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
        role=role,
        plan=_plan_for(user, role)
    )
