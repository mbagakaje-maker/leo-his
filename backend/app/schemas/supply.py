from pydantic import BaseModel, Field, field_validator
from datetime import date, datetime
from uuid import UUID
from typing import Optional, List, Dict, Any


class SupplierCreate(BaseModel):
    name: str = Field(min_length=2)
    contact_person: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None
    payment_terms: Optional[str] = None
    default_lead_time_days: int = Field(default=7, ge=0, le=365)


class SupplierUpdate(BaseModel):
    name: Optional[str] = None
    contact_person: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None
    payment_terms: Optional[str] = None
    default_lead_time_days: Optional[int] = Field(default=None, ge=0, le=365)
    status: Optional[str] = None

    @field_validator('status')
    @classmethod
    def check_status(cls, v):
        if v is not None and v not in ('active', 'inactive'):
            raise ValueError('Status must be active or inactive')
        return v


class SupplierOut(BaseModel):
    id: UUID
    name: str
    contact_person: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None
    payment_terms: Optional[str] = None
    default_lead_time_days: Optional[int] = 7
    status: Optional[str] = 'active'
    created_at: datetime

    class Config:
        from_attributes = True


class ItemPolicyIn(BaseModel):
    ven_class: Optional[str] = None
    is_protected: Optional[bool] = None
    lead_time_days: Optional[int] = Field(default=None, ge=0, le=365)
    safety_stock: Optional[float] = Field(default=None, ge=0)
    max_level: Optional[int] = Field(default=None, ge=0)
    pack_size: Optional[int] = Field(default=None, ge=1)
    unit_cost: Optional[float] = Field(default=None, ge=0)
    preferred_supplier_id: Optional[UUID] = None
    storage_condition: Optional[str] = None

    @field_validator('ven_class')
    @classmethod
    def check_ven(cls, v):
        if v is not None and v not in ('V', 'E', 'N'):
            raise ValueError('VEN class must be V, E or N')
        return v


class AdjustRequest(BaseModel):
    counted_quantity: int = Field(ge=0)
    reason: str = Field(min_length=3)


class WriteOffRequest(BaseModel):
    reason: str
    quantity: Optional[int] = Field(default=None, ge=1)

    @field_validator('reason')
    @classmethod
    def check_reason(cls, v):
        if v not in ('expired', 'damaged', 'recalled'):
            raise ValueError('Reason must be expired, damaged or recalled')
        return v


class ReasonRequest(BaseModel):
    reason: str = Field(min_length=3)


class BatchOut(BaseModel):
    id: UUID
    item_id: UUID
    batch_number: str
    expiry_date: Optional[date] = None
    quantity_received: int
    quantity_remaining: int
    unit_cost: Optional[float] = None
    supplier_id: Optional[UUID] = None
    grn_id: Optional[UUID] = None
    status: Optional[str] = 'active'
    received_at: datetime

    class Config:
        from_attributes = True


class MovementOut(BaseModel):
    id: UUID
    item_id: UUID
    batch_id: Optional[UUID] = None
    type: str
    quantity: int
    reason: str
    department: Optional[str] = None
    requestor: Optional[str] = None
    purpose: Optional[str] = None
    reference_type: Optional[str] = None
    reference_id: Optional[UUID] = None
    unit_cost: Optional[float] = None
    balance_after: Optional[int] = None
    recorded_by: Optional[UUID] = None
    recorded_at: datetime

    class Config:
        from_attributes = True


class POLineIn(BaseModel):
    item_id: UUID
    quantity: int = Field(gt=0)
    unit_cost: float = Field(ge=0)


class POCreate(BaseModel):
    supplier_id: UUID
    expected_delivery_date: Optional[date] = None
    notes: Optional[str] = None
    lines: List[POLineIn]


class POOut(BaseModel):
    id: UUID
    po_number: str
    supplier_id: UUID
    order_date: Optional[date] = None
    expected_delivery_date: Optional[date] = None
    delivery_date: Optional[date] = None
    items: List[Dict[str, Any]] = []
    total: Optional[float] = 0
    status: str
    source: Optional[str] = 'manual'
    notes: Optional[str] = None
    status_note: Optional[str] = None
    created_by: Optional[UUID] = None
    created_at: datetime
    submitted_at: Optional[datetime] = None
    approved_by: Optional[UUID] = None
    approved_at: Optional[datetime] = None
    ordered_at: Optional[datetime] = None
    received_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class ReceiveLine(BaseModel):
    item_id: UUID
    batch_number: Optional[str] = None
    expiry_date: Optional[date] = None
    quantity_accepted: int = Field(default=0, ge=0)
    quantity_rejected: int = Field(default=0, ge=0)
    rejection_reason: Optional[str] = None
    unit_cost: Optional[float] = Field(default=None, ge=0)


class ReceiveRequest(BaseModel):
    delivery_note_number: Optional[str] = None
    notes: Optional[str] = None
    lines: List[ReceiveLine]


class GoodsReceiptOut(BaseModel):
    id: UUID
    grn_number: str
    po_id: UUID
    supplier_id: Optional[UUID] = None
    delivery_note_number: Optional[str] = None
    items: List[Dict[str, Any]] = []
    notes: Optional[str] = None
    received_by: Optional[UUID] = None
    received_at: datetime
    warnings: List[str] = []

    class Config:
        from_attributes = True


class ReqLineIn(BaseModel):
    item_id: UUID
    quantity: int = Field(gt=0)


class RequisitionCreate(BaseModel):
    department: str = Field(min_length=2)
    notes: Optional[str] = None
    lines: List[ReqLineIn]


class IssueLine(BaseModel):
    item_id: UUID
    quantity_issued: int = Field(ge=0)


class IssueRequest(BaseModel):
    lines: List[IssueLine] = []


class RequisitionOut(BaseModel):
    id: UUID
    req_number: str
    department: str
    requested_by: Optional[UUID] = None
    requested_by_role: Optional[str] = None
    items: List[Dict[str, Any]] = []
    status: str
    notes: Optional[str] = None
    rejection_reason: Optional[str] = None
    issued_by: Optional[UUID] = None
    issued_at: Optional[datetime] = None
    created_at: datetime

    class Config:
        from_attributes = True


class RecommendationOut(BaseModel):
    id: UUID
    item_id: UUID
    item_name: Optional[str] = None
    engine: Optional[str] = None
    status: str
    urgency: Optional[str] = 'normal'
    recommended_qty: int
    unit_cost: Optional[float] = None
    supplier_id: Optional[UUID] = None
    reason: Optional[str] = None
    explanation: Optional[Dict[str, Any]] = None
    created_at: datetime
    reviewed_by: Optional[UUID] = None
    reviewed_at: Optional[datetime] = None
    review_note: Optional[str] = None
    po_id: Optional[UUID] = None

    class Config:
        from_attributes = True


class ReviewRequest(BaseModel):
    decision: str
    note: Optional[str] = None

    @field_validator('decision')
    @classmethod
    def check_decision(cls, v):
        if v not in ('approved', 'rejected'):
            raise ValueError('Decision must be approved or rejected')
        return v


class CreatePosRequest(BaseModel):
    recommendation_ids: Optional[List[UUID]] = None


class SubstituteIn(BaseModel):
    substitute_item_id: UUID
    clinical_note: Optional[str] = None


class StockoutOut(BaseModel):
    id: UUID
    item_id: UUID
    item_name: Optional[str] = None
    started_at: datetime
    ended_at: Optional[datetime] = None
    unmet_demand: Optional[int] = 0
    source: Optional[str] = None

    class Config:
        from_attributes = True
