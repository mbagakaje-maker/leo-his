from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from datetime import datetime

from app.core.database import get_db
from app.core.security import verify_password, hash_password
from app.core.jwt import create_access_token
from app.core.events import event_bus
from app.models.system_user import SystemUser
from app.schemas.auth import UserLogin, Token, UserCreate

router = APIRouter(prefix="/auth", tags=["auth"])

@router.post("/register", response_model=Token)
def register(payload: UserCreate, db: Session = Depends(get_db)):
    existing = db.query(SystemUser).filter(SystemUser.email == payload.email).first()
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")

    user = SystemUser(
        email=payload.email,
        password_hash=hash_password(payload.password),
        role=payload.role,
        department=payload.department,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    event_bus.publish(
        event_type="user.created",
        resource_type="system_user",
        resource_id=str(user.id),
        actor_id=str(user.id),
        actor_role=user.role,
        payload={"email": user.email, "role": user.role, "department": user.department},
    )

    token = create_access_token({"sub": str(user.id), "role": user.role})
    return Token(access_token=token, role=user.role)

@router.post("/login", response_model=Token)
def login(payload: UserLogin, db: Session = Depends(get_db)):
    user = db.query(SystemUser).filter(SystemUser.email == payload.email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account is inactive")

    user.last_login = datetime.utcnow()
    db.commit()

    event_bus.publish(
        event_type="user.login",
        resource_type="system_user",
        resource_id=str(user.id),
        actor_id=str(user.id),
        actor_role=user.role,
        payload={"email": user.email},
    )

    token = create_access_token({"sub": str(user.id), "role": user.role})
    return Token(access_token=token, role=user.role)
