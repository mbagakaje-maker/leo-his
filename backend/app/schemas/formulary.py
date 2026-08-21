from pydantic import BaseModel
from datetime import datetime
from uuid import UUID
from typing import Optional

class FormularyItemOut(BaseModel):
    id: UUID
    name: str
    generic_name: Optional[str] = None
    drug_class: Optional[str] = None
    common_allergy_class: Optional[str] = None
    is_controlled: str
    created_at: datetime

    class Config:
        from_attributes = True

class FormularyItemCreate(BaseModel):
    name: str
    generic_name: Optional[str] = None
    drug_class: Optional[str] = None
    common_allergy_class: Optional[str] = None
    is_controlled: str = 'no'
