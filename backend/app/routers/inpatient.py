from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import datetime
from pydantic import BaseModel
from uuid import UUID

from app.core.database import get_db
from app.core.rbac import require_roles
from app.core.events import event_bus
from app.models.ward import Ward, Bed
from app.models.admission import Admission
from app.models.ward_round import WardRound
from app.schemas.inpatient import (
    WardOut, BedOut, AdmissionCreate, DischargeRequest, AdmissionOut,
    WardRoundCreate, WardRoundOut,
)

router = APIRouter(prefix='/inpatient', tags=['inpatient'])

CLINICAL_ROLES = ('doctor', 'clinical_officer')
IPD_ROLES = ('doctor', 'clinical_officer', 'nurse', 'management')

class TransferRequest(BaseModel):
    new_ward_id: UUID
    new_bed_id: UUID
    reason: Optional[str] = None

@router.get('/wards', response_model=List[WardOut])
def list_wards(db: Session = Depends(get_db), user: dict = Depends(require_roles(*IPD_ROLES))):
    return db.query(Ward).order_by(Ward.name).all()

@router.get('/beds', response_model=List[BedOut])
def list_beds(ward_id: Optional[str] = None, status: Optional[str] = None, db: Session = Depends(get_db), user: dict = Depends(require_roles(*IPD_ROLES))):
    query = db.query(Bed)
    if ward_id:
        query = query.filter(Bed.ward_id == ward_id)
    if status:
        query = query.filter(Bed.status == status)
    return query.order_by(Bed.bed_number).all()

@router.post('/seed-wards')
def seed_wards(db: Session = Depends(get_db), user: dict = Depends(require_roles('sys_admin'))):
    existing = db.query(Ward).count()
    if existing > 0:
        return {'status': 'already seeded', 'count': existing}
    return {'status': 'skip'}

@router.post('/admissions', response_model=AdmissionOut)
def admit_patient(payload: AdmissionCreate, db: Session = Depends(get_db), user: dict = Depends(require_roles(*CLINICAL_ROLES))):
    bed = db.query(Bed).filter(Bed.id == payload.bed_id).first()
    if not bed:
        raise HTTPException(status_code=404, detail='Bed not found')
    if bed.status != 'available':
        raise HTTPException(status_code=400, detail='Selected bed is not available')

    admission = Admission(
        patient_id=payload.patient_id,
        ward_id=payload.ward_id,
        bed_id=payload.bed_id,
        diagnosis=payload.diagnosis,
        attending_physician_id=payload.attending_physician_id or user['user_id'],
        admitted_by=user['user_id'],
        status='active',
    )
    db.add(admission)

    bed.status = 'occupied'
    db.commit()
    db.refresh(admission)

    event_bus.publish(
        event_type='admission.created',
        resource_type='admission',
        resource_id=str(admission.id),
        actor_id=user['user_id'],
        actor_role=user['role'],
        payload={'patient_id': str(admission.patient_id), 'diagnosis': admission.diagnosis},
    )

    return admission

@router.get('/admissions', response_model=List[AdmissionOut])
def list_admissions(status: Optional[str] = None, patient_id: Optional[str] = None, db: Session = Depends(get_db), user: dict = Depends(require_roles(*IPD_ROLES))):
    query = db.query(Admission)
    if status:
        query = query.filter(Admission.status == status)
    if patient_id:
        query = query.filter(Admission.patient_id == patient_id)
    return query.order_by(Admission.admitted_at.desc()).limit(100).all()

@router.patch('/admissions/{admission_id}/transfer', response_model=AdmissionOut)
def transfer_patient(admission_id: str, payload: TransferRequest, db: Session = Depends(get_db), user: dict = Depends(require_roles(*CLINICAL_ROLES, 'nurse'))):
    admission = db.query(Admission).filter(Admission.id == admission_id).first()
    if not admission or admission.status != 'active':
        raise HTTPException(status_code=400, detail='Admission not found or not active')

    new_bed = db.query(Bed).filter(Bed.id == payload.new_bed_id).first()
    if not new_bed:
        raise HTTPException(status_code=404, detail='Target bed not found')
    if new_bed.status != 'available':
        raise HTTPException(status_code=400, detail='Target bed is not available')

    old_bed = db.query(Bed).filter(Bed.id == admission.bed_id).first()
    if old_bed:
        old_bed.status = 'available'

    admission.ward_id = payload.new_ward_id
    admission.bed_id = payload.new_bed_id
    new_bed.status = 'occupied'

    round_note = WardRound(
        admission_id=admission.id,
        recorded_by=user['user_id'],
        notes='Patient transferred to new bed/ward.' + (' Reason: ' + payload.reason if payload.reason else ''),
    )
    db.add(round_note)

    db.commit()
    db.refresh(admission)

    event_bus.publish(
        event_type='admission.transferred',
        resource_type='admission',
        resource_id=str(admission.id),
        actor_id=user['user_id'],
        actor_role=user['role'],
        payload={'new_ward_id': str(payload.new_ward_id), 'new_bed_id': str(payload.new_bed_id)},
    )

    return admission

@router.post('/rounds', response_model=WardRoundOut)
def add_ward_round(payload: WardRoundCreate, db: Session = Depends(get_db), user: dict = Depends(require_roles(*CLINICAL_ROLES, 'nurse'))):
    admission = db.query(Admission).filter(Admission.id == payload.admission_id).first()
    if not admission or admission.status != 'active':
        raise HTTPException(status_code=400, detail='Admission not found or not active')

    round_note = WardRound(admission_id=payload.admission_id, recorded_by=user['user_id'], notes=payload.notes)
    db.add(round_note)
    db.commit()
    db.refresh(round_note)

    event_bus.publish(
        event_type='ward.round_recorded',
        resource_type='ward_round',
        resource_id=str(round_note.id),
        actor_id=user['user_id'],
        actor_role=user['role'],
        payload={'admission_id': str(payload.admission_id)},
    )

    return round_note

@router.get('/rounds', response_model=List[WardRoundOut])
def list_ward_rounds(admission_id: str, db: Session = Depends(get_db), user: dict = Depends(require_roles(*IPD_ROLES))):
    return db.query(WardRound).filter(WardRound.admission_id == admission_id).order_by(WardRound.created_at.desc()).all()

@router.patch('/admissions/{admission_id}/discharge', response_model=AdmissionOut)
def discharge_patient(admission_id: str, payload: DischargeRequest, db: Session = Depends(get_db), user: dict = Depends(require_roles(*CLINICAL_ROLES))):
    admission = db.query(Admission).filter(Admission.id == admission_id).first()
    if not admission:
        raise HTTPException(status_code=404, detail='Admission not found')
    if admission.status != 'active':
        raise HTTPException(status_code=400, detail='Admission is not active')

    admission.status = 'discharged'
    admission.discharged_at = datetime.utcnow()
    admission.discharge_summary = payload.discharge_summary
    admission.discharge_medications = payload.discharge_medications
    admission.follow_up_instructions = payload.follow_up_instructions
    admission.discharged_by = user['user_id']

    bed = db.query(Bed).filter(Bed.id == admission.bed_id).first()
    if bed:
        bed.status = 'available'

    db.commit()
    db.refresh(admission)

    event_bus.publish(
        event_type='admission.discharged',
        resource_type='admission',
        resource_id=str(admission.id),
        actor_id=user['user_id'],
        actor_role=user['role'],
        payload={'patient_id': str(admission.patient_id)},
    )

    return admission
