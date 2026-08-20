from pydantic import BaseModel
from datetime import date, time, datetime
from uuid import UUID
from typing import Optional

class AppointmentCreate(BaseModel):
    patient_id: UUID
    practitioner_id: Optional[UUID] = None
    department: str
    reason: Optional[str] = None
    appointment_date: date
    appointment_time: time
    type: str

class AppointmentOut(BaseModel):
    id: UUID
    patient_id: UUID
    practitioner_id: Optional[UUID] = None
    department: str
    reason: Optional[str] = None
    appointment_date: date
    appointment_time: time
    status: str
    type: str
    created_by: Optional[UUID] = None
    created_at: datetime

    class Config:
        from_attributes = True
