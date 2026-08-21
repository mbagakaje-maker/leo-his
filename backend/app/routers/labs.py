from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import datetime

from app.core.database import get_db
from app.core.rbac import require_roles
from app.core.events import event_bus
from app.models.lab_request import LabRequest
from app.schemas.lab import LabRequestCreate, LabResultEntry, LabRequestOut

router = APIRouter(prefix='/labs', tags=['labs'])

CLINICAL_ROLES = ('doctor', 'clinical_officer')
LAB_VIEW_ROLES = ('doctor', 'clinical_officer', 'labtech', 'nurse', 'management')

@router.post('/', response_model=LabRequestOut)
def create_lab_request(payload: LabRequestCreate, db: Session = Depends(get_db), user: dict = Depends(require_roles(*CLINICAL_ROLES))):
    req = LabRequest(**payload.model_dump(), ordered_by=user['user_id'], status='ordered')
    db.add(req)
    db.commit()
    db.refresh(req)

    event_bus.publish(
        event_type='lab.requested',
        resource_type='lab_request',
        resource_id=str(req.id),
        actor_id=user['user_id'],
        actor_role=user['role'],
        payload={'test_name': req.test_name, 'patient_id': str(req.patient_id)},
    )

    return req

@router.get('/', response_model=List[LabRequestOut])
def list_lab_requests(status: Optional[str] = None, patient_id: Optional[str] = None, db: Session = Depends(get_db), user: dict = Depends(require_roles(*LAB_VIEW_ROLES))):
    query = db.query(LabRequest)
    if status:
        query = query.filter(LabRequest.status == status)
    if patient_id:
        query = query.filter(LabRequest.patient_id == patient_id)
    return query.order_by(LabRequest.created_at.desc()).limit(100).all()

@router.patch('/{lab_id}/collect', response_model=LabRequestOut)
def collect_sample(lab_id: str, db: Session = Depends(get_db), user: dict = Depends(require_roles('labtech'))):
    req = db.query(LabRequest).filter(LabRequest.id == lab_id).first()
    if not req:
        raise HTTPException(status_code=404, detail='Lab request not found')
    if req.status != 'ordered':
        raise HTTPException(status_code=400, detail='Sample can only be collected for a newly ordered request')

    req.status = 'collected'
    req.collected_at = datetime.utcnow()
    req.collected_by = user['user_id']
    db.commit()
    db.refresh(req)

    event_bus.publish(
        event_type='lab.sample_collected',
        resource_type='lab_request',
        resource_id=str(req.id),
        actor_id=user['user_id'],
        actor_role=user['role'],
        payload={'test_name': req.test_name},
    )

    return req

@router.patch('/{lab_id}/result', response_model=LabRequestOut)
def enter_result(lab_id: str, payload: LabResultEntry, db: Session = Depends(get_db), user: dict = Depends(require_roles('labtech'))):
    req = db.query(LabRequest).filter(LabRequest.id == lab_id).first()
    if not req:
        raise HTTPException(status_code=404, detail='Lab request not found')
    if req.status != 'collected':
        raise HTTPException(status_code=400, detail='Sample must be collected before a result can be entered')

    req.result_value = payload.result_value
    req.result_unit = payload.result_unit
    req.reference_range = payload.reference_range
    req.abnormal = payload.abnormal
    req.critical = payload.critical
    req.status = 'resulted'
    req.resulted_at = datetime.utcnow()
    req.resulted_by = user['user_id']
    db.commit()
    db.refresh(req)

    event_bus.publish(
        event_type='lab.result_entered',
        resource_type='lab_request',
        resource_id=str(req.id),
        actor_id=user['user_id'],
        actor_role=user['role'],
        payload={'test_name': req.test_name, 'result_value': req.result_value, 'abnormal': req.abnormal, 'critical': req.critical},
    )

    return req

@router.patch('/{lab_id}/release', response_model=LabRequestOut)
def release_result(lab_id: str, db: Session = Depends(get_db), user: dict = Depends(require_roles('labtech'))):
    req = db.query(LabRequest).filter(LabRequest.id == lab_id).first()
    if not req:
        raise HTTPException(status_code=404, detail='Lab request not found')
    if req.status != 'resulted':
        raise HTTPException(status_code=400, detail='Result must be entered before it can be released')

    req.status = 'released'
    req.released_at = datetime.utcnow()
    req.released_by = user['user_id']
    db.commit()
    db.refresh(req)

    event_bus.publish(
        event_type='lab.result_released' if not req.critical else 'lab.critical_result_released',
        resource_type='lab_request',
        resource_id=str(req.id),
        actor_id=user['user_id'],
        actor_role=user['role'],
        payload={'test_name': req.test_name, 'patient_id': str(req.patient_id), 'critical': req.critical},
    )

    return req

@router.patch('/{lab_id}/cancel', response_model=LabRequestOut)
def cancel_lab_request(lab_id: str, db: Session = Depends(get_db), user: dict = Depends(require_roles(*CLINICAL_ROLES, 'labtech'))):
    req = db.query(LabRequest).filter(LabRequest.id == lab_id).first()
    if not req:
        raise HTTPException(status_code=404, detail='Lab request not found')
    if req.status in ('released', 'cancelled'):
        raise HTTPException(status_code=400, detail='This request can no longer be cancelled')

    req.status = 'cancelled'
    db.commit()
    db.refresh(req)
    return req
