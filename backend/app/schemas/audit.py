from pydantic import BaseModel
from datetime import datetime
from uuid import UUID
from typing import Optional, Any

class AuditLogOut(BaseModel):
    id: UUID
    user_id: Optional[UUID] = None
    action: Optional[str] = None
    resource_type: Optional[str] = None
    resource_id: Optional[UUID] = None
    details: Optional[Any] = None
    created_at: datetime

    class Config:
        from_attributes = True
