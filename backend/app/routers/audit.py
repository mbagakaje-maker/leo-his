from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from typing import List, Optional

from app.core.database import get_db
from app.core.rbac import require_roles
from app.models.audit_log import AuditLog
from app.schemas.audit import AuditLogOut

router = APIRouter(prefix='/audit-logs', tags=['audit'])

@router.get('/', response_model=List[AuditLogOut])
def list_audit_logs(action: Optional[str] = None, db: Session = Depends(get_db), user: dict = Depends(require_roles('sys_admin'))):
    query = db.query(AuditLog)
    if action:
        query = query.filter(AuditLog.action == action)
    return query.order_by(AuditLog.created_at.desc()).limit(100).all()
