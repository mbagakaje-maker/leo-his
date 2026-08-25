from pydantic import BaseModel
from datetime import datetime
from uuid import UUID
from typing import Optional

class MedicationRequestCreate(BaseModel):
    patient_id: UUID
    encounter_id: Optional[UUID] = None
    admission_id: Optional[UUID] = None
    medication_name: str
    dosage: Optional[str] = None
    frequency: Optional[str] = None
    route: Optional[str] = None
    quantity: int = 1

class MedicationRequestOut(BaseModel):
    id: UUID
    patient_id: UUID
    encounter_id: Optional[UUID] = None
    admission_id: Optional[UUID] = None
    prescriber_id: Optional[UUID] = None
    medication_name: str
    dosage: Optional[str] = None
    frequency: Optional[str] = None
    route: Optional[str] = None
    quantity: int
    status: str
    prescribed_at: datetime
    dispensed_at: Optional[datetime] = None
    dispensed_by: Optional[UUID] = None

    class Config:
        from_attributes = True
