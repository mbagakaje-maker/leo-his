from sqlalchemy import Column, Text, Numeric, DateTime
from sqlalchemy.dialects.postgresql import UUID, JSONB
import uuid
from datetime import datetime
from app.core.database import Base

class Invoice(Base):
    __tablename__ = "invoice"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    patient_id = Column(UUID(as_uuid=True))
    invoice_number = Column(Text, unique=True)
    items = Column(JSONB)
    subtotal = Column(Numeric)
    tax = Column(Numeric, default=0)
    total = Column(Numeric)
    status = Column(Text, default="draft")
    created_by = Column(UUID(as_uuid=True))
    created_at = Column(DateTime, default=datetime.utcnow)
