from sqlalchemy import Column, Text, Numeric, DateTime
from sqlalchemy.dialects.postgresql import UUID
import uuid
from datetime import datetime
from app.core.database import Base

class Payment(Base):
    __tablename__ = "payment"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    patient_id = Column(UUID(as_uuid=True))
    invoice_id = Column(UUID(as_uuid=True))
    amount = Column(Numeric)
    method = Column(Text)
    reference = Column(Text, nullable=True)
    status = Column(Text, default="completed")
    recorded_by = Column(UUID(as_uuid=True))
    recorded_at = Column(DateTime, default=datetime.utcnow)
