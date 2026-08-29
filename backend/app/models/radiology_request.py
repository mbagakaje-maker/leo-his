from sqlalchemy import Column, Text, Boolean, DateTime
from sqlalchemy.dialects.postgresql import UUID
import uuid
from datetime import datetime
from app.core.database import Base

class RadiologyRequest(Base):
    __tablename__ = "radiology_request"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    patient_id = Column(UUID(as_uuid=True))
    encounter_id = Column(UUID(as_uuid=True), nullable=True)
    admission_id = Column(UUID(as_uuid=True), nullable=True)
    ordered_by = Column(UUID(as_uuid=True))
    study_type = Column(Text)
    clinical_indication = Column(Text, nullable=True)
    status = Column(Text, default="ordered")

    scheduled_at = Column(DateTime, nullable=True)
    scheduled_by = Column(UUID(as_uuid=True), nullable=True)

    performed_at = Column(DateTime, nullable=True)
    performed_by = Column(UUID(as_uuid=True), nullable=True)

    report_text = Column(Text, nullable=True)
    critical_finding = Column(Boolean, default=False)
    reported_at = Column(DateTime, nullable=True)
    reported_by = Column(UUID(as_uuid=True), nullable=True)

    released_at = Column(DateTime, nullable=True)
    released_by = Column(UUID(as_uuid=True), nullable=True)

    acknowledged = Column(Boolean, default=False)
    acknowledged_at = Column(DateTime, nullable=True)
    acknowledged_by = Column(UUID(as_uuid=True), nullable=True)

    created_at = Column(DateTime, default=datetime.utcnow)
