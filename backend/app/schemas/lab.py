from pydantic import BaseModel
from datetime import datetime
from uuid import UUID
from typing import Optional

class LabRequestCreate(BaseModel):
    patient_id: UUID
    encounter_id: Optional[UUID] = None
    admission_id: Optional[UUID] = None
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
    admission_id: Optional[UUID] = None
    ordered_by: Optional[UUID] = None
    test_name: str
    status: str
    collected_at: Optional[datetime] = None
    collected_by: Optional[UUID] = None
    result_value: Optional[str] = None
    result_unit: Optional[str] = None
    reference_range: Optional[str] = None
    abnormal: Optional[bool] = False
    critical: Optional[bool] = False
    resulted_at: Optional[datetime] = None
    resulted_by: Optional[UUID] = None
    released_at: Optional[datetime] = None
    released_by: Optional[UUID] = None
    acknowledged: Optional[bool] = False
    acknowledged_at: Optional[datetime] = None
    acknowledged_by: Optional[UUID] = None
    notes: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True

class LabCatalogOut(BaseModel):
    id: UUID
    name: str
    loinc_code: Optional[str] = None
    default_unit: Optional[str] = None
    ref_low: Optional[float] = None
    ref_high: Optional[float] = None
    critical_low: Optional[float] = None
    critical_high: Optional[float] = None

    class Config:
        from_attributes = True
