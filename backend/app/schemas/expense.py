from pydantic import BaseModel, Field
from datetime import date, datetime
from uuid import UUID
from typing import Optional

class ExpenseCreate(BaseModel):
    category: str
    description: str
    amount: float = Field(gt=0)
    vendor: Optional[str] = None
    expense_date: date

class ExpenseOut(BaseModel):
    id: UUID
    category: str
    description: Optional[str] = None
    amount: float
    vendor: Optional[str] = None
    expense_date: date
    recorded_by: Optional[UUID] = None
    recorded_at: datetime

    class Config:
        from_attributes = True
