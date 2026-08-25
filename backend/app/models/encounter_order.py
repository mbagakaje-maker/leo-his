from sqlalchemy import Column, Text, DateTime
from sqlalchemy.dialects.postgresql import UUID
import uuid
from datetime import datetime
from app.core.database import Base

class EncounterOrder(Base):
    __tablename__ = "encounter_order"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    encounter_id = Column(UUID(as_uuid=True), nullable=True)
    admission_id = Column(UUID(as_uuid=True), nullable=True)
    patient_id = Column(UUID(as_uuid=True))
    order_type = Column(Text)
    description = Column(Text)
    status = Column(Text, default="ordered")
    ordered_by = Column(UUID(as_uuid=True))
    created_at = Column(DateTime, default=datetime.utcnow)
