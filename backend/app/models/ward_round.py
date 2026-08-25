from sqlalchemy import Column, Text, DateTime
from sqlalchemy.dialects.postgresql import UUID
import uuid
from datetime import datetime
from app.core.database import Base

class WardRound(Base):
    __tablename__ = "ward_round"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    admission_id = Column(UUID(as_uuid=True))
    recorded_by = Column(UUID(as_uuid=True))
    notes = Column(Text)
    created_at = Column(DateTime, default=datetime.utcnow)
