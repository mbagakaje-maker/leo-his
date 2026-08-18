from fastapi import APIRouter, Depends
from app.core.rbac import require_roles

router = APIRouter(prefix="/test", tags=["test-rbac"])

@router.get("/doctor-only")
def doctor_only_route(user: dict = Depends(require_roles("doctor"))):
    return {"message": "Welcome, doctor", "user": user}

@router.get("/clinical-staff")
def clinical_staff_route(user: dict = Depends(require_roles("doctor", "nurse", "clinical_officer"))):
    return {"message": "Welcome, clinical staff", "user": user}

@router.get("/admin-only")
def admin_only_route(user: dict = Depends(require_roles("sys_admin"))):
    return {"message": "Welcome, admin", "user": user}
