from sqlalchemy import Column, Text, Numeric, DateTime
from sqlalchemy.dialects.postgresql import UUID
import uuid
from datetime import datetime
from app.core.database import Base

class InsuranceClaim(Base):
    __tablename__ = "insurance_claim"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    patient_id = Column(UUID(as_uuid=True))
    invoice_id = Column(UUID(as_uuid=True), nullable=True)
    insurer = Column(Text)
    policy_number = Column(Text, nullable=True)
    amount = Column(Numeric)
    status = Column(Text, default="submitted")
    rejection_reason = Column(Text, nullable=True)
    submitted_by = Column(UUID(as_uuid=True))
    submitted_at = Column(DateTime, default=datetime.utcnow)
    resolved_at = Column(DateTime, nullable=True)
    resolved_by = Column(UUID(as_uuid=True), nullable=True)
