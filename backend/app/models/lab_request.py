from sqlalchemy import Column, Text, Boolean, DateTime
from sqlalchemy.dialects.postgresql import UUID
import uuid
from datetime import datetime
from app.core.database import Base

class LabRequest(Base):
    __tablename__ = "lab_request"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    patient_id = Column(UUID(as_uuid=True))
    encounter_id = Column(UUID(as_uuid=True), nullable=True)
    admission_id = Column(UUID(as_uuid=True), nullable=True)
    ordered_by = Column(UUID(as_uuid=True))
    test_name = Column(Text)
    status = Column(Text, default="ordered")

    collected_at = Column(DateTime, nullable=True)
    collected_by = Column(UUID(as_uuid=True), nullable=True)

    result_value = Column(Text, nullable=True)
    result_unit = Column(Text, nullable=True)
    reference_range = Column(Text, nullable=True)
    abnormal = Column(Boolean, default=False)
    critical = Column(Boolean, default=False)
    resulted_at = Column(DateTime, nullable=True)
    resulted_by = Column(UUID(as_uuid=True), nullable=True)

    released_at = Column(DateTime, nullable=True)
    released_by = Column(UUID(as_uuid=True), nullable=True)

    acknowledged = Column(Boolean, default=False)
    acknowledged_at = Column(DateTime, nullable=True)
    acknowledged_by = Column(UUID(as_uuid=True), nullable=True)

    notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
