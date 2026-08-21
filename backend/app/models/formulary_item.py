from sqlalchemy import Column, Text, DateTime
from sqlalchemy.dialects.postgresql import UUID
import uuid
from datetime import datetime
from app.core.database import Base

class FormularyItem(Base):
    __tablename__ = "formulary_item"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = Column(Text)
    generic_name = Column(Text, nullable=True)
    drug_class = Column(Text, nullable=True)
    common_allergy_class = Column(Text, nullable=True)
    is_controlled = Column(Text, default="no")
    created_at = Column(DateTime, default=datetime.utcnow)
