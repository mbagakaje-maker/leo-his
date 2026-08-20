from sqlalchemy import Column, Text, Date, Time, DateTime
from sqlalchemy.dialects.postgresql import UUID
import uuid
from datetime import datetime
from app.core.database import Base

class Appointment(Base):
    __tablename__ = "appointment"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    patient_id = Column(UUID(as_uuid=True))
    practitioner_id = Column(UUID(as_uuid=True), nullable=True)
    department = Column(Text)
    reason = Column(Text, nullable=True)
    appointment_date = Column(Date)
    appointment_time = Column(Time)
    status = Column(Text, default="scheduled")
    type = Column(Text)
    created_by = Column(UUID(as_uuid=True), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
