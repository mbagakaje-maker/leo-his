from sqlalchemy.orm import Session
from app.models.audit_log import AuditLog
from app.core.database import SessionLocal

def log_event_to_audit(event: dict):
    db: Session = SessionLocal()
    try:
        entry = AuditLog(
            user_id=event.get("actor_id") or None,
            action=event.get("event_type"),
            resource_type=event.get("resource_type"),
            resource_id=event.get("resource_id") or None,
            details=event.get("payload"),
        )
        db.add(entry)
        db.commit()
    finally:
        db.close()
