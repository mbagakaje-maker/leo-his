from fastapi import Depends, HTTPException, status
from app.core.deps import get_current_user

VALID_ROLES = [
    "sys_admin", "sys_support", "doctor", "clinical_officer", "nurse",
    "labtech", "radiologist", "pharmacist", "physiotherapist",
    "management", "accounts", "reception", "hr", "supplychain"
]

def require_roles(*allowed_roles: str):
    def role_checker(current_user: dict = Depends(get_current_user)) -> dict:
        if current_user["role"] not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Role '{current_user['role']}' is not permitted to access this resource"
            )
        return current_user
    return role_checker
