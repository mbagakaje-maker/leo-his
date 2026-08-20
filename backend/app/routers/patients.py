from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import or_, and_
from typing import List, Optional

from app.core.database import get_db
from app.core.deps import get_current_user
from app.core.events import event_bus
from app.models.patient import Patient
from app.schemas.patient import PatientCreate, PatientOut

router = APIRouter(prefix='/patients', tags=['patients'])

@router.post('/', response_model=PatientOut)
def create_patient(payload: PatientCreate, db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    patient = Patient(**payload.model_dump())
    db.add(patient)
    db.commit()
    db.refresh(patient)

    event_bus.publish(
        event_type='patient.registered',
        resource_type='patient',
        resource_id=str(patient.id),
        actor_id=user['user_id'],
        actor_role=user['role'],
        payload={'first_name': patient.first_name, 'last_name': patient.last_name},
    )

    return patient

@router.get('/check-duplicate', response_model=List[PatientOut])
def check_duplicate(first_name: str, last_name: str, dob: str, db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    return db.query(Patient).filter(
        and_(
            Patient.first_name.ilike(first_name),
            Patient.last_name.ilike(last_name),
            Patient.dob == dob,
        )
    ).all()

@router.get('/', response_model=List[PatientOut])
def list_patients(search: Optional[str] = None, db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    query = db.query(Patient)
    if search:
        pattern = '%' + search + '%'
        query = query.filter(or_(Patient.first_name.ilike(pattern), Patient.last_name.ilike(pattern)))
    return query.order_by(Patient.created_at.desc()).limit(50).all()

@router.get('/{patient_id}', response_model=PatientOut)
def get_patient(patient_id: str, db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    patient = db.query(Patient).filter(Patient.id == patient_id).first()
    if not patient:
        raise HTTPException(status_code=404, detail='Patient not found')
    return patient
