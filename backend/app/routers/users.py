from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List

from app.core.database import get_db
from app.core.rbac import require_roles
from app.core.events import event_bus
from app.models.system_user import SystemUser
from app.schemas.user import UserOut

router = APIRouter(prefix='/users', tags=['users'])

@router.get('/', response_model=List[UserOut])
def list_users(db: Session = Depends(get_db), user: dict = Depends(require_roles('sys_admin'))):
    return db.query(SystemUser).order_by(SystemUser.created_at.desc()).all()

@router.patch('/{user_id}/status', response_model=UserOut)
def toggle_user_status(user_id: str, db: Session = Depends(get_db), user: dict = Depends(require_roles('sys_admin'))):
    target = db.query(SystemUser).filter(SystemUser.id == user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail='User not found')

    target.is_active = not target.is_active
    db.commit()
    db.refresh(target)

    event_bus.publish(
        event_type='user.deactivated' if not target.is_active else 'user.activated',
        resource_type='system_user',
        resource_id=str(target.id),
        actor_id=user['user_id'],
        actor_role=user['role'],
        payload={'email': target.email, 'is_active': target.is_active},
    )

    return target
