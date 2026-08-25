from pydantic import BaseModel
from datetime import datetime
from uuid import UUID
from typing import Optional

class ObservationCreate(BaseModel):
    patient_id: UUID
    encounter_id: Optional[UUID] = None
    admission_id: Optional[UUID] = None
    code: str
    value: str
    unit: Optional[str] = None
    reference_range: Optional[str] = None
    abnormal: bool = False

class ObservationOut(BaseModel):
    id: UUID
    patient_id: UUID
    encounter_id: Optional[UUID] = None
    admission_id: Optional[UUID] = None
    code: str
    value: str
    unit: Optional[str] = None
    reference_range: Optional[str] = None
    abnormal: bool
    observed_at: datetime

    class Config:
        from_attributes = True
