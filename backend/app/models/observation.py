from sqlalchemy import Column, Text, DateTime, Boolean
from sqlalchemy.dialects.postgresql import UUID
import uuid
from datetime import datetime
from app.core.database import Base

class Observation(Base):
    __tablename__ = "observation"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    patient_id = Column(UUID(as_uuid=True))
    encounter_id = Column(UUID(as_uuid=True), nullable=True)
    admission_id = Column(UUID(as_uuid=True), nullable=True)
    code = Column(Text)
    value = Column(Text)
    unit = Column(Text, nullable=True)
    reference_range = Column(Text, nullable=True)
    abnormal = Column(Boolean, default=False)
    observed_at = Column(DateTime, default=datetime.utcnow)
