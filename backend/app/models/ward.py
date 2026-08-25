from sqlalchemy import Column, Text, Integer, DateTime
from sqlalchemy.dialects.postgresql import UUID
import uuid
from datetime import datetime
from app.core.database import Base

class Ward(Base):
    __tablename__ = "ward"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = Column(Text)
    ward_type = Column(Text, default="general")
    created_at = Column(DateTime, default=datetime.utcnow)

class Bed(Base):
    __tablename__ = "bed"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    ward_id = Column(UUID(as_uuid=True))
    bed_number = Column(Text)
    status = Column(Text, default="available")
    created_at = Column(DateTime, default=datetime.utcnow)
