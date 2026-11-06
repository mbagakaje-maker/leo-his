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
from app.models.patient import Patient
from app.models.formulary_item import FormularyItem
from app.schemas.medication import MedicationRequestCreate, MedicationRequestOut
from app.services.stock import consume_fefo, InsufficientStock, log_unmet_demand, load_batches, stock_position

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
def list_medications(status: Optional[str] = None, patient_id: Optional[str] = None, admission_id: Optional[str] = None, db: Session = Depends(get_db), user: dict = Depends(require_roles('doctor', 'clinical_officer', 'pharmacist', 'nurse', 'management'))):
    query = db.query(MedicationRequest)
    if status:
        query = query.filter(MedicationRequest.status == status)
    if patient_id:
        query = query.filter(MedicationRequest.patient_id == patient_id)
    if admission_id:
        query = query.filter(MedicationRequest.admission_id == admission_id)
    return query.order_by(MedicationRequest.prescribed_at.desc()).limit(100).all()

@router.get('/{med_id}/safety-check')
def safety_check(med_id: str, db: Session = Depends(get_db), user: dict = Depends(require_roles('pharmacist'))):
    med = db.query(MedicationRequest).filter(MedicationRequest.id == med_id).first()
    if not med:
        raise HTTPException(status_code=404, detail='Medication request not found')

    patient = db.query(Patient).filter(Patient.id == med.patient_id).first()
    formulary_entry = db.query(FormularyItem).filter(func.lower(FormularyItem.name) == func.lower(med.medication_name)).first()

    warnings = []
    if patient and patient.allergies and formulary_entry and formulary_entry.common_allergy_class:
        if formulary_entry.common_allergy_class.lower() in patient.allergies.lower():
            warnings.append('ALLERGY ALERT: Patient has a documented allergy matching this medication class (' + formulary_entry.common_allergy_class + ').')

    if formulary_entry and formulary_entry.is_controlled == 'yes':
        warnings.append('This is a controlled substance. Verify prescriber authorization and follow facility protocol.')

    stock_item = db.query(InventoryItem).filter(func.lower(InventoryItem.item_name) == func.lower(med.medication_name)).first()
    usable = None
    if not stock_item:
        warnings.append('No matching inventory item found. Stock cannot be automatically deducted.')
    else:
        pos = stock_position(stock_item, load_batches(db, stock_item.id))
        usable = pos['usable']
        if usable < med.quantity:
            message = 'Insufficient usable stock: only ' + str(usable) + ' ' + str(stock_item.unit) + ' available, ' + str(med.quantity) + ' requested.'
            if pos['on_hand'] > usable:
                message += ' ' + str(pos['on_hand'] - usable) + ' on hand are expired or quarantined.'
            warnings.append(message)

    return {
        'patient_allergies': patient.allergies if patient else None,
        'formulary_match': formulary_entry is not None,
        'drug_class': formulary_entry.drug_class if formulary_entry else None,
        'is_controlled': formulary_entry.is_controlled if formulary_entry else 'unknown',
        'stock_available': usable,
        'warnings': warnings,
    }

@router.patch('/{med_id}/verify', response_model=MedicationRequestOut)
def verify_medication(med_id: str, db: Session = Depends(get_db), user: dict = Depends(require_roles('pharmacist'))):
    med = db.query(MedicationRequest).filter(MedicationRequest.id == med_id).first()
    if not med:
        raise HTTPException(status_code=404, detail='Medication request not found')
    if med.status != 'active':
        raise HTTPException(status_code=400, detail='Only active prescriptions can be verified')

    med.status = 'verified'
    db.commit()
    db.refresh(med)

    event_bus.publish(
        event_type='medication.verified',
        resource_type='medication_request',
        resource_id=str(med.id),
        actor_id=user['user_id'],
        actor_role=user['role'],
        payload={'medication_name': med.medication_name},
    )

    return med

@router.patch('/{med_id}/dispense', response_model=MedicationRequestOut)
def dispense_medication(med_id: str, db: Session = Depends(get_db), user: dict = Depends(require_roles('pharmacist'))):
    med = db.query(MedicationRequest).filter(MedicationRequest.id == med_id).first()
    if not med:
        raise HTTPException(status_code=404, detail='Medication request not found')
    if med.status != 'verified':
        raise HTTPException(status_code=400, detail='Prescription must be verified before dispensing')

    stock_item = db.query(InventoryItem).filter(func.lower(InventoryItem.item_name) == func.lower(med.medication_name)).first()
    if stock_item:
        try:
            consume_fefo(
                db, stock_item, med.quantity, 'dispensed', user['user_id'],
                department='Pharmacy', purpose='Dispensed to patient',
                reference_type='medication_request', reference_id=med.id,
            )
        except InsufficientStock as exc:
            log_unmet_demand(db, stock_item, med.quantity)
            db.commit()
            raise HTTPException(status_code=400, detail=str(exc))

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
    if med.status not in ('active', 'verified'):
        raise HTTPException(status_code=400, detail='Only active or verified prescriptions can be cancelled')

    med.status = 'cancelled'
    db.commit()
    db.refresh(med)
    return med
