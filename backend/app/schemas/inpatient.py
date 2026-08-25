from pydantic import BaseModel
from datetime import datetime
from uuid import UUID
from typing import Optional

class WardOut(BaseModel):
    id: UUID
    name: str
    ward_type: str

    class Config:
        from_attributes = True

class BedOut(BaseModel):
    id: UUID
    ward_id: UUID
    bed_number: str
    status: str

    class Config:
        from_attributes = True

class AdmissionCreate(BaseModel):
    patient_id: UUID
    ward_id: UUID
    bed_id: UUID
    diagnosis: str
    attending_physician_id: Optional[UUID] = None

class DischargeRequest(BaseModel):
    discharge_summary: str
    discharge_medications: Optional[str] = None
    follow_up_instructions: Optional[str] = None

class AdmissionOut(BaseModel):
    id: UUID
    patient_id: UUID
    ward_id: UUID
    bed_id: UUID
    diagnosis: str
    attending_physician_id: Optional[UUID] = None
    admitted_by: Optional[UUID] = None
    status: str
    admitted_at: datetime
    discharged_at: Optional[datetime] = None
    discharge_summary: Optional[str] = None
    discharge_medications: Optional[str] = None
    follow_up_instructions: Optional[str] = None
    discharged_by: Optional[UUID] = None

    class Config:
        from_attributes = True

class WardRoundCreate(BaseModel):
    admission_id: UUID
    notes: str

class WardRoundOut(BaseModel):
    id: UUID
    admission_id: UUID
    recorded_by: Optional[UUID] = None
    notes: str
    created_at: datetime

    class Config:
        from_attributes = True
