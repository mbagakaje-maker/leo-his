from pydantic import BaseModel
from datetime import datetime
from uuid import UUID
from typing import Optional

class RadiologyRequestCreate(BaseModel):
    patient_id: UUID
    encounter_id: Optional[UUID] = None
    admission_id: Optional[UUID] = None
    study_type: str
    clinical_indication: Optional[str] = None

class RadiologyReportEntry(BaseModel):
    report_text: str
    critical_finding: bool = False

class RadiologyRequestOut(BaseModel):
    id: UUID
    patient_id: UUID
    encounter_id: Optional[UUID] = None
    admission_id: Optional[UUID] = None
    ordered_by: Optional[UUID] = None
    study_type: str
    clinical_indication: Optional[str] = None
    status: str
    scheduled_at: Optional[datetime] = None
    scheduled_by: Optional[UUID] = None
    performed_at: Optional[datetime] = None
    performed_by: Optional[UUID] = None
    report_text: Optional[str] = None
    critical_finding: Optional[bool] = False
    reported_at: Optional[datetime] = None
    reported_by: Optional[UUID] = None
    released_at: Optional[datetime] = None
    released_by: Optional[UUID] = None
    acknowledged: Optional[bool] = False
    acknowledged_at: Optional[datetime] = None
    acknowledged_by: Optional[UUID] = None
    created_at: datetime

    class Config:
        from_attributes = True
