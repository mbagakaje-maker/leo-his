from pydantic import BaseModel
from datetime import datetime
from uuid import UUID
from typing import Optional

class InsuranceClaimCreate(BaseModel):
    patient_id: UUID
    invoice_id: Optional[UUID] = None
    insurer: str
    policy_number: Optional[str] = None
    amount: float

class ClaimResolution(BaseModel):
    status: str
    rejection_reason: Optional[str] = None

class InsuranceClaimOut(BaseModel):
    id: UUID
    patient_id: UUID
    invoice_id: Optional[UUID] = None
    insurer: str
    policy_number: Optional[str] = None
    amount: float
    status: str
    rejection_reason: Optional[str] = None
    submitted_by: Optional[UUID] = None
    submitted_at: datetime
    resolved_at: Optional[datetime] = None
    resolved_by: Optional[UUID] = None

    class Config:
        from_attributes = True
