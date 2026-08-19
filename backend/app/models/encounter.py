from sqlalchemy import Column, Text, DateTime
from sqlalchemy.dialects.postgresql import UUID
import uuid
from datetime import datetime
from app.core.database import Base

class Encounter(Base):
    __tablename__ = "encounter"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    patient_id = Column(UUID(as_uuid=True))
    encounter_type = Column(Text, default="outpatient")
    visit_type = Column(Text, default="new")
    priority = Column(Text, default="medium")
    room = Column(Text, nullable=True)
    status = Column(Text, default="in-progress")
    department = Column(Text)
    clinician_id = Column(UUID(as_uuid=True))
    started_at = Column(DateTime, default=datetime.utcnow)
    ended_at = Column(DateTime, nullable=True)

    subjective = Column(Text, nullable=True)
    objective_notes = Column(Text, nullable=True)
    assessment = Column(Text, nullable=True)
    diagnosis = Column(Text, nullable=True)
    diagnosis_code = Column(Text, nullable=True)
    plan = Column(Text, nullable=True)

    created_at = Column(DateTime, default=datetime.utcnow)
