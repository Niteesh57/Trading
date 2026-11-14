from fastapi import APIRouter, Depends, HTTPException, status
from typing import Dict, Any
from pydantic import BaseModel, Field

from ..core.security import get_current_user
from ..services import admin_service

router = APIRouter(prefix="/api/admin", tags=["Admin Console & System Monitoring"])

def require_admin(current_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    """Dependency verifying the caller has administrator privileges."""
    email = current_user.get("email")
    role = current_user.get("role")
    if email == "admin517@gmail.com" or role == "admin":
        return current_user
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Administrative privileges required to access this resource."
    )


class UserStatusUpdatePayload(BaseModel):
    is_active: bool = Field(..., description="Active status flag")


@router.get("/users")
def list_users(
    page: int = 1,
    limit: int = 50,
    admin_user: Dict[str, Any] = Depends(require_admin)
):
    """List registered users with statistics and status flags."""
    return admin_service.get_users_list(page=page, limit=limit)


@router.put("/users/{user_id}/status")
def update_user_status(
    user_id: str,
    payload: UserStatusUpdatePayload,
    admin_user: Dict[str, Any] = Depends(require_admin)
):
    """Enable or disable a user account."""
    admin_id = admin_user.get("id") or admin_user.get("sub")
    return admin_service.toggle_user_status(admin_id, user_id, payload.is_active)


class UserPlanUpdatePayload(BaseModel):
    plan: str = Field(..., pattern="^(free|premium)$", description="free or premium")


@router.put("/users/{user_id}/plan")
def update_user_plan(
    user_id: str,
    payload: UserPlanUpdatePayload,
    admin_user: Dict[str, Any] = Depends(require_admin)
):
    """Switch a user between the free and premium plan (takes effect on their next request)."""
    admin_id = admin_user.get("id") or admin_user.get("sub")
    return admin_service.set_user_plan(admin_id, user_id, payload.plan)


@router.get("/stats")
def get_system_stats(admin_user: Dict[str, Any] = Depends(require_admin)):
    """Retrieve high-level system metrics and platform health."""
    return admin_service.get_system_stats()


@router.post("/cache/clear")
def clear_cache(admin_user: Dict[str, Any] = Depends(require_admin)):
    """Flush server-side in-memory market cache."""
    admin_id = admin_user.get("id") or admin_user.get("sub")
    return admin_service.clear_system_caches(admin_id)


@router.get("/audit-log")
def get_audit_trail(
    page: int = 1,
    limit: int = 50,
    admin_user: Dict[str, Any] = Depends(require_admin)
):
    """Retrieve administrative action audit log."""
    return admin_service.get_audit_logs(page=page, limit=limit)
