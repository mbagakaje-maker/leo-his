from pydantic import BaseModel
from datetime import datetime
from uuid import UUID
from typing import Optional

class EncounterCreate(BaseModel):
    patient_id: UUID
    department: str
    encounter_type: str = "outpatient"
    visit_type: str = "new"
    priority: str = "medium"
    room: Optional[str] = None

class EncounterClose(BaseModel):
    subjective: Optional[str] = None
    objective_notes: Optional[str] = None
    assessment: Optional[str] = None
    diagnosis: str
    diagnosis_code: Optional[str] = None
    plan: Optional[str] = None
    status: str = "finished"

class EncounterOut(BaseModel):
    id: UUID
    patient_id: UUID
    encounter_type: str
    visit_type: Optional[str] = "new"
    priority: Optional[str] = "medium"
    room: Optional[str] = None
    status: str
    department: Optional[str] = None
    clinician_id: Optional[UUID] = None
    started_at: datetime
    ended_at: Optional[datetime] = None
    subjective: Optional[str] = None
    objective_notes: Optional[str] = None
    assessment: Optional[str] = None
    diagnosis: Optional[str] = None
    diagnosis_code: Optional[str] = None
    plan: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True
