from sqlalchemy import Column, Text, Numeric, Integer, Boolean, Date, DateTime
from sqlalchemy.dialects.postgresql import UUID, JSONB
import uuid
from datetime import datetime
from app.core.database import Base


class Supplier(Base):
    __tablename__ = "supplier"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = Column(Text, nullable=False)
    contact_person = Column(Text, nullable=True)
    phone = Column(Text, nullable=True)
    email = Column(Text, nullable=True)
    address = Column(Text, nullable=True)
    payment_terms = Column(Text, nullable=True)
    default_lead_time_days = Column(Integer, default=7)
    status = Column(Text, default="active")
    created_at = Column(DateTime, default=datetime.utcnow)


class ItemPolicy(Base):
    __tablename__ = "item_policy"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    item_id = Column(UUID(as_uuid=True), unique=True, index=True, nullable=False)
    ven_class = Column(Text, default="E")
    abc_class = Column(Text, nullable=True)
    is_protected = Column(Boolean, default=False)
    lead_time_days = Column(Integer, nullable=True)
    safety_stock = Column(Numeric, nullable=True)
    max_level = Column(Integer, nullable=True)
    pack_size = Column(Integer, default=1)
    unit_cost = Column(Numeric, nullable=True)
    preferred_supplier_id = Column(UUID(as_uuid=True), nullable=True)
    storage_condition = Column(Text, nullable=True)
    updated_by = Column(UUID(as_uuid=True), nullable=True)
    updated_at = Column(DateTime, default=datetime.utcnow)


class StockBatch(Base):
    __tablename__ = "stock_batch"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    item_id = Column(UUID(as_uuid=True), index=True, nullable=False)
    batch_number = Column(Text, nullable=False)
    expiry_date = Column(Date, nullable=True)
    quantity_received = Column(Integer, nullable=False)
    quantity_remaining = Column(Integer, nullable=False)
    unit_cost = Column(Numeric, nullable=True)
    supplier_id = Column(UUID(as_uuid=True), nullable=True)
    grn_id = Column(UUID(as_uuid=True), nullable=True)
    status = Column(Text, default="active")
    received_at = Column(DateTime, default=datetime.utcnow)


class StockMovement(Base):
    __tablename__ = "stock_movement"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    item_id = Column(UUID(as_uuid=True), index=True, nullable=False)
    batch_id = Column(UUID(as_uuid=True), nullable=True)
    type = Column(Text, nullable=False)
    quantity = Column(Integer, nullable=False)
    reason = Column(Text, nullable=False)
    department = Column(Text, nullable=True)
    requestor = Column(Text, nullable=True)
    purpose = Column(Text, nullable=True)
    reference_type = Column(Text, nullable=True)
    reference_id = Column(UUID(as_uuid=True), nullable=True)
    unit_cost = Column(Numeric, nullable=True)
    balance_after = Column(Integer, nullable=True)
    recorded_by = Column(UUID(as_uuid=True), nullable=True)
    recorded_at = Column(DateTime, default=datetime.utcnow, index=True)


class PurchaseOrder(Base):
    __tablename__ = "purchase_order"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    po_number = Column(Text, unique=True, nullable=False)
    supplier_id = Column(UUID(as_uuid=True), nullable=False)
    order_date = Column(Date, nullable=True)
    expected_delivery_date = Column(Date, nullable=True)
    delivery_date = Column(Date, nullable=True)
    items = Column(JSONB, default=list)
    total = Column(Numeric, default=0)
    status = Column(Text, default="draft")
    source = Column(Text, default="manual")
    notes = Column(Text, nullable=True)
    status_note = Column(Text, nullable=True)
    created_by = Column(UUID(as_uuid=True), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    submitted_at = Column(DateTime, nullable=True)
    approved_by = Column(UUID(as_uuid=True), nullable=True)
    approved_at = Column(DateTime, nullable=True)
    ordered_at = Column(DateTime, nullable=True)
    received_at = Column(DateTime, nullable=True)


class GoodsReceipt(Base):
    __tablename__ = "goods_receipt"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    grn_number = Column(Text, unique=True, nullable=False)
    po_id = Column(UUID(as_uuid=True), index=True, nullable=False)
    supplier_id = Column(UUID(as_uuid=True), nullable=True)
    delivery_note_number = Column(Text, nullable=True)
    items = Column(JSONB, default=list)
    notes = Column(Text, nullable=True)
    received_by = Column(UUID(as_uuid=True), nullable=True)
    received_at = Column(DateTime, default=datetime.utcnow)


class StockRequisition(Base):
    __tablename__ = "stock_requisition"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    req_number = Column(Text, unique=True, nullable=False)
    department = Column(Text, nullable=False)
    requested_by = Column(UUID(as_uuid=True), nullable=True)
    requested_by_role = Column(Text, nullable=True)
    items = Column(JSONB, default=list)
    status = Column(Text, default="pending")
    notes = Column(Text, nullable=True)
    rejection_reason = Column(Text, nullable=True)
    issued_by = Column(UUID(as_uuid=True), nullable=True)
    issued_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class StockoutEvent(Base):
    __tablename__ = "stockout_event"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    item_id = Column(UUID(as_uuid=True), index=True, nullable=False)
    item_name = Column(Text, nullable=True)
    started_at = Column(DateTime, default=datetime.utcnow)
    ended_at = Column(DateTime, nullable=True)
    unmet_demand = Column(Integer, default=0)
    source = Column(Text, default="zero_balance")


class ProcurementRecommendation(Base):
    __tablename__ = "procurement_recommendation"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    item_id = Column(UUID(as_uuid=True), index=True, nullable=False)
    item_name = Column(Text, nullable=True)
    engine = Column(Text, default="rule_based_v1")
    status = Column(Text, default="pending")
    urgency = Column(Text, default="normal")
    recommended_qty = Column(Integer, nullable=False)
    unit_cost = Column(Numeric, nullable=True)
    supplier_id = Column(UUID(as_uuid=True), nullable=True)
    reason = Column(Text, nullable=True)
    explanation = Column(JSONB, nullable=True)
    generated_by = Column(UUID(as_uuid=True), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    reviewed_by = Column(UUID(as_uuid=True), nullable=True)
    reviewed_at = Column(DateTime, nullable=True)
    review_note = Column(Text, nullable=True)
    po_id = Column(UUID(as_uuid=True), nullable=True)


class ItemSubstitute(Base):
    __tablename__ = "item_substitute"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    item_id = Column(UUID(as_uuid=True), index=True, nullable=False)
    substitute_item_id = Column(UUID(as_uuid=True), nullable=False)
    clinical_note = Column(Text, nullable=True)
    status = Column(Text, default="approved")
    added_by = Column(UUID(as_uuid=True), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
