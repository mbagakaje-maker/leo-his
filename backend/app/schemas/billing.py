from pydantic import BaseModel, field_validator
from datetime import datetime
from uuid import UUID
from typing import Optional, List

DEPARTMENTS = ['OPD', 'IPD', 'Laboratory', 'Radiology', 'Pharmacy', 'Other']

class InvoiceLineItem(BaseModel):
    description: str
    quantity: float = 1
    unit_price: float
    amount: float
    department: Optional[str] = None

    @field_validator('department')
    @classmethod
    def check_department(cls, value):
        if value is not None and value not in DEPARTMENTS:
            raise ValueError('Unknown department: ' + str(value))
        return value

class InvoiceCreate(BaseModel):
    patient_id: UUID
    items: List[InvoiceLineItem]
    tax: float = 0

class InvoiceOut(BaseModel):
    id: UUID
    patient_id: UUID
    invoice_number: str
    items: List[InvoiceLineItem]
    subtotal: float
    tax: float
    total: float
    status: str
    created_by: Optional[UUID] = None
    created_at: datetime

    class Config:
        from_attributes = True

class PaymentCreate(BaseModel):
    patient_id: UUID
    invoice_id: UUID
    amount: float
    method: str
    reference: Optional[str] = None

class PaymentOut(BaseModel):
    id: UUID
    patient_id: UUID
    invoice_id: UUID
    amount: float
    method: str
    reference: Optional[str] = None
    status: str
    recorded_by: Optional[UUID] = None
    recorded_at: datetime

    class Config:
        from_attributes = True
