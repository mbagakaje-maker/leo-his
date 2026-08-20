from pydantic import BaseModel
from datetime import date, datetime
from uuid import UUID
from typing import Optional

class InventoryItemCreate(BaseModel):
    item_name: str
    category: str = 'medication'
    sku: Optional[str] = None
    quantity: int
    unit: str = 'units'
    unit_price: Optional[float] = None
    reorder_level: int = 10
    expiry_date: Optional[date] = None

class InventoryItemOut(BaseModel):
    id: UUID
    item_name: str
    category: str
    sku: Optional[str] = None
    quantity: int
    unit: str
    unit_price: Optional[float] = None
    reorder_level: int
    expiry_date: Optional[date] = None
    created_at: datetime

    class Config:
        from_attributes = True
