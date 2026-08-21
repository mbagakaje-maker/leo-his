from pydantic import BaseModel
from datetime import datetime
from uuid import UUID
from typing import Optional

class LabRequestCreate(BaseModel):
    patient_id: UUID
    encounter_id: Optional[UUID] = None
    test_name: str
    notes: Optional[str] = None

class LabResultEntry(BaseModel):
    result_value: str
    result_unit: Optional[str] = None
    reference_range: Optional[str] = None
    abnormal: bool = False
    critical: bool = False

class LabRequestOut(BaseModel):
    id: UUID
    patient_id: UUID
    encounter_id: Optional[UUID] = None
    ordered_by: Optional[UUID] = None
    test_name: str
    status: str
    collected_at: Optional[datetime] = None
    collected_by: Optional[UUID] = None
    result_value: Optional[str] = None
    result_unit: Optional[str] = None
    reference_range: Optional[str] = None
    abnormal: bool
    critical: bool
    resulted_at: Optional[datetime] = None
    resulted_by: Optional[UUID] = None
    released_at: Optional[datetime] = None
    released_by: Optional[UUID] = None
    notes: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True
