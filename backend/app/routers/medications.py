from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import func
from typing import List, Optional
from datetime import datetime

from app.core.database import get_db
from app.core.rbac import require_roles
from app.core.events import event_bus
from app.models.medication_request import MedicationRequest
from app.models.inventory_item import InventoryItem
from app.schemas.medication import MedicationRequestCreate, MedicationRequestOut

router = APIRouter(prefix='/medications', tags=['medications'])

@router.post('/', response_model=MedicationRequestOut)
def prescribe_medication(payload: MedicationRequestCreate, db: Session = Depends(get_db), user: dict = Depends(require_roles('doctor', 'clinical_officer'))):
    med = MedicationRequest(**payload.model_dump(), prescriber_id=user['user_id'], status='active')
    db.add(med)
    db.commit()
    db.refresh(med)

    event_bus.publish(
        event_type='medication.prescribed',
        resource_type='medication_request',
        resource_id=str(med.id),
        actor_id=user['user_id'],
        actor_role=user['role'],
        payload={'medication_name': med.medication_name, 'patient_id': str(med.patient_id)},
    )

    return med

@router.get('/', response_model=List[MedicationRequestOut])
def list_medications(status: Optional[str] = None, patient_id: Optional[str] = None, db: Session = Depends(get_db), user: dict = Depends(require_roles('doctor', 'clinical_officer', 'pharmacist', 'nurse', 'management'))):
    query = db.query(MedicationRequest)
    if status:
        query = query.filter(MedicationRequest.status == status)
    if patient_id:
        query = query.filter(MedicationRequest.patient_id == patient_id)
    return query.order_by(MedicationRequest.prescribed_at.desc()).limit(100).all()

@router.patch('/{med_id}/dispense', response_model=MedicationRequestOut)
def dispense_medication(med_id: str, db: Session = Depends(get_db), user: dict = Depends(require_roles('pharmacist'))):
    med = db.query(MedicationRequest).filter(MedicationRequest.id == med_id).first()
    if not med:
        raise HTTPException(status_code=404, detail='Medication request not found')
    if med.status != 'active':
        raise HTTPException(status_code=400, detail='Medication is not in an active state')

    stock_item = db.query(InventoryItem).filter(func.lower(InventoryItem.item_name) == func.lower(med.medication_name)).first()
    if stock_item:
        if stock_item.quantity < med.quantity:
            raise HTTPException(status_code=400, detail='Insufficient stock: only ' + str(stock_item.quantity) + ' ' + stock_item.unit + ' available')
        stock_item.quantity -= med.quantity

    med.status = 'dispensed'
    med.dispensed_at = datetime.utcnow()
    med.dispensed_by = user['user_id']
    db.commit()
    db.refresh(med)

    event_bus.publish(
        event_type='medication.dispensed',
        resource_type='medication_request',
        resource_id=str(med.id),
        actor_id=user['user_id'],
        actor_role=user['role'],
        payload={'medication_name': med.medication_name, 'quantity': med.quantity, 'stock_found': stock_item is not None},
    )

    return med

@router.patch('/{med_id}/cancel', response_model=MedicationRequestOut)
def cancel_medication(med_id: str, db: Session = Depends(get_db), user: dict = Depends(require_roles('doctor', 'clinical_officer', 'pharmacist'))):
    med = db.query(MedicationRequest).filter(MedicationRequest.id == med_id).first()
    if not med:
        raise HTTPException(status_code=404, detail='Medication request not found')
    if med.status != 'active':
        raise HTTPException(status_code=400, detail='Only active medication requests can be cancelled')

    med.status = 'cancelled'
    db.commit()
    db.refresh(med)
    return med
