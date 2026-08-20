from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from typing import List

from app.core.database import get_db
from app.core.rbac import require_roles
from app.core.events import event_bus
from app.models.inventory_item import InventoryItem
from app.schemas.inventory import InventoryItemCreate, InventoryItemOut

router = APIRouter(prefix='/inventory', tags=['inventory'])

@router.get('/', response_model=List[InventoryItemOut])
def list_inventory(db: Session = Depends(get_db), user: dict = Depends(require_roles('pharmacist', 'sys_admin', 'supplychain', 'management'))):
    return db.query(InventoryItem).order_by(InventoryItem.item_name).all()

@router.post('/', response_model=InventoryItemOut)
def add_inventory(payload: InventoryItemCreate, db: Session = Depends(get_db), user: dict = Depends(require_roles('pharmacist', 'sys_admin', 'supplychain'))):
    item = InventoryItem(**payload.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)

    event_bus.publish(
        event_type='inventory.received',
        resource_type='inventory_item',
        resource_id=str(item.id),
        actor_id=user['user_id'],
        actor_role=user['role'],
        payload={'item_name': item.item_name, 'quantity': item.quantity},
    )

    return item
