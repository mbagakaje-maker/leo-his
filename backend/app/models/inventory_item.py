from sqlalchemy import Column, Text, Integer, Numeric, Date, DateTime
from sqlalchemy.dialects.postgresql import UUID
import uuid
from datetime import datetime
from app.core.database import Base

class InventoryItem(Base):
    __tablename__ = "inventory_item"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    item_name = Column(Text)
    category = Column(Text, default="medication")
    sku = Column(Text, nullable=True)
    quantity = Column(Integer, default=0)
    unit = Column(Text, default="units")
    unit_price = Column(Numeric, nullable=True)
    reorder_level = Column(Integer, default=10)
    expiry_date = Column(Date, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
