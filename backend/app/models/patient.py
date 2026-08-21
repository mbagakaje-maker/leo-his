from sqlalchemy import Column, String, Date, DateTime, Text
from sqlalchemy.dialects.postgresql import UUID
import uuid
from datetime import datetime
from app.core.database import Base

class Patient(Base):
    __tablename__ = "patient"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    external_id = Column(Text)
    first_name = Column(Text)
    last_name = Column(Text)
    dob = Column(Date)
    gender = Column(Text)
    phone = Column(Text)
    email = Column(Text)
    address = Column(Text)
    insurance_provider = Column(Text)
    policy_number = Column(Text)
    allergies = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
