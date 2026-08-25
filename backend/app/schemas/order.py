from pydantic import BaseModel
from datetime import datetime
from uuid import UUID
from typing import Optional

class OrderCreate(BaseModel):
    encounter_id: Optional[UUID] = None
    admission_id: Optional[UUID] = None
    patient_id: UUID
    order_type: str
    description: str

class OrderOut(BaseModel):
    id: UUID
    encounter_id: Optional[UUID] = None
    admission_id: Optional[UUID] = None
    patient_id: UUID
    order_type: str
    description: str
    status: str
    ordered_by: Optional[UUID] = None
    created_at: datetime

    class Config:
        from_attributes = True
