from sqlalchemy import Column, Text, Integer, DateTime
from sqlalchemy.dialects.postgresql import UUID
import uuid
from datetime import datetime
from app.core.database import Base

class MedicationRequest(Base):
    __tablename__ = "medication_request"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    patient_id = Column(UUID(as_uuid=True))
    encounter_id = Column(UUID(as_uuid=True), nullable=True)
    admission_id = Column(UUID(as_uuid=True), nullable=True)
    prescriber_id = Column(UUID(as_uuid=True))
    medication_name = Column(Text)
    dosage = Column(Text, nullable=True)
    frequency = Column(Text, nullable=True)
    route = Column(Text, nullable=True)
    quantity = Column(Integer, default=1)
    status = Column(Text, default="active")
    prescribed_at = Column(DateTime, default=datetime.utcnow)
    dispensed_at = Column(DateTime, nullable=True)
    dispensed_by = Column(UUID(as_uuid=True), nullable=True)
