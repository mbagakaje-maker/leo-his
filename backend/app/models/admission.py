from sqlalchemy import Column, Text, DateTime
from sqlalchemy.dialects.postgresql import UUID
import uuid
from datetime import datetime
from app.core.database import Base

class Admission(Base):
    __tablename__ = "admission"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    patient_id = Column(UUID(as_uuid=True))
    ward_id = Column(UUID(as_uuid=True))
    bed_id = Column(UUID(as_uuid=True))
    diagnosis = Column(Text)
    attending_physician_id = Column(UUID(as_uuid=True))
    admitted_by = Column(UUID(as_uuid=True))
    status = Column(Text, default="active")
    admitted_at = Column(DateTime, default=datetime.utcnow)
    discharged_at = Column(DateTime, nullable=True)
    discharge_summary = Column(Text, nullable=True)
    discharge_medications = Column(Text, nullable=True)
    follow_up_instructions = Column(Text, nullable=True)
    discharged_by = Column(UUID(as_uuid=True), nullable=True)
