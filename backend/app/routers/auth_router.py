from fastapi import APIRouter, Depends, HTTPException, status
from typing import Dict, Any

from ..models.user_model import (
    UserRegisterRequest,
    UserLoginRequest,
    UserPasswordChangeRequest,
    UserResponse,
    TokenResponse
)
from ..services.auth_service import (
    register_user,
    authenticate_user,
    change_user_password,
    get_user_profile
)
from ..core.security import get_current_user

router = APIRouter(prefix="/api/auth", tags=["User Authentication & Security"])


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register_endpoint(payload: UserRegisterRequest):
    """
    Register a new user account.
    Returns a signed JWT access token and user profile.
    """
    return register_user(payload)


@router.post("/login", response_model=TokenResponse)
def login_endpoint(payload: UserLoginRequest):
    """
    Authenticate user credentials (email or username + password).
    Returns a signed JWT access token and user profile.
    """
    return authenticate_user(payload)


@router.get("/me", response_model=UserResponse)
def get_current_user_profile(current_user: Dict[str, Any] = Depends(get_current_user)):
    """
    Get profile information of the currently authenticated user.
    Requires valid JWT Bearer token in the Authorization header.
    """
    user_id = current_user.get("id") or current_user.get("sub") or current_user.get("user_id")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid user session."
        )
    return get_user_profile(user_id)


@router.post("/change-password")
@router.put("/change-password")
def change_password_endpoint(
    payload: UserPasswordChangeRequest,
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    """
    Change password for the currently authenticated user.
    Requires valid current password.
    """
    user_id = current_user.get("id") or current_user.get("sub") or current_user.get("user_id")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid user session."
        )
    change_user_password(user_id, payload)
    return {"status": "success", "message": "Password changed successfully."}
