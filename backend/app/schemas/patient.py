from pydantic import BaseModel
from datetime import date, datetime
from uuid import UUID
from typing import Optional

class PatientCreate(BaseModel):
    first_name: str
    last_name: str
    dob: date
    gender: str
    phone: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None
    insurance_provider: Optional[str] = None
    policy_number: Optional[str] = None
    allergies: Optional[str] = None

class PatientOut(BaseModel):
    id: UUID
    first_name: str
    last_name: str
    dob: date
    gender: str
    phone: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None
    insurance_provider: Optional[str] = None
    policy_number: Optional[str] = None
    allergies: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True
