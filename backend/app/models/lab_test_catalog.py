from sqlalchemy import Column, Text, Numeric, DateTime
from sqlalchemy.dialects.postgresql import UUID
import uuid
from datetime import datetime
from app.core.database import Base

class LabTestCatalog(Base):
    __tablename__ = "lab_test_catalog"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = Column(Text)
    loinc_code = Column(Text, nullable=True)
    default_unit = Column(Text, nullable=True)
    ref_low = Column(Numeric, nullable=True)
    ref_high = Column(Numeric, nullable=True)
    critical_low = Column(Numeric, nullable=True)
    critical_high = Column(Numeric, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
