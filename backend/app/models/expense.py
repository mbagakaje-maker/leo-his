from sqlalchemy import Column, Text, Numeric, Date, DateTime
from sqlalchemy.dialects.postgresql import UUID
import uuid
from datetime import datetime
from app.core.database import Base

class Expense(Base):
    __tablename__ = "expense"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    category = Column(Text)
    description = Column(Text)
    amount = Column(Numeric)
    vendor = Column(Text, nullable=True)
    expense_date = Column(Date)
    recorded_by = Column(UUID(as_uuid=True))
    recorded_at = Column(DateTime, default=datetime.utcnow)
