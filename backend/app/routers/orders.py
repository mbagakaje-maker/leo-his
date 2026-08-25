from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from typing import List, Optional

from app.core.database import get_db
from app.core.rbac import require_roles
from app.core.events import event_bus
from app.models.encounter_order import EncounterOrder
from app.schemas.order import OrderCreate, OrderOut

router = APIRouter(prefix='/orders', tags=['orders'])

@router.post('/', response_model=OrderOut)
def create_order(payload: OrderCreate, db: Session = Depends(get_db), user: dict = Depends(require_roles('doctor', 'clinical_officer'))):
    order = EncounterOrder(
        encounter_id=payload.encounter_id,
        admission_id=payload.admission_id,
        patient_id=payload.patient_id,
        order_type=payload.order_type,
        description=payload.description,
        ordered_by=user['user_id'],
        status='ordered',
    )
    db.add(order)
    db.commit()
    db.refresh(order)

    event_bus.publish(
        event_type=payload.order_type + '.requested',
        resource_type='encounter_order',
        resource_id=str(order.id),
        actor_id=user['user_id'],
        actor_role=user['role'],
        payload={'description': order.description, 'patient_id': str(order.patient_id)},
    )

    return order

@router.get('/', response_model=List[OrderOut])
def list_orders(encounter_id: Optional[str] = None, admission_id: Optional[str] = None, patient_id: Optional[str] = None, db: Session = Depends(get_db), user: dict = Depends(require_roles('doctor', 'clinical_officer', 'nurse', 'labtech', 'radiologist', 'pharmacist', 'management'))):
    query = db.query(EncounterOrder)
    if encounter_id:
        query = query.filter(EncounterOrder.encounter_id == encounter_id)
    if admission_id:
        query = query.filter(EncounterOrder.admission_id == admission_id)
    if patient_id:
        query = query.filter(EncounterOrder.patient_id == patient_id)
    return query.order_by(EncounterOrder.created_at.desc()).all()
