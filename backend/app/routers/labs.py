from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import func
from typing import List, Optional
from datetime import datetime

from app.core.database import get_db
from app.core.rbac import require_roles
from app.core.events import event_bus
from app.models.lab_request import LabRequest
from app.models.lab_test_catalog import LabTestCatalog
from app.schemas.lab import LabRequestCreate, LabResultEntry, LabRequestOut, LabCatalogOut

router = APIRouter(prefix='/labs', tags=['labs'])

CLINICAL_ROLES = ('doctor', 'clinical_officer')
LAB_VIEW_ROLES = ('doctor', 'clinical_officer', 'labtech', 'nurse', 'management')

@router.get('/catalog', response_model=List[LabCatalogOut])
def list_catalog(search: Optional[str] = None, db: Session = Depends(get_db), user: dict = Depends(require_roles(*LAB_VIEW_ROLES))):
    query = db.query(LabTestCatalog)
    if search:
        query = query.filter(LabTestCatalog.name.ilike('%' + search + '%'))
    return query.order_by(LabTestCatalog.name).limit(20).all()

@router.post('/catalog/seed')
def seed_catalog(db: Session = Depends(get_db), user: dict = Depends(require_roles('sys_admin'))):
    existing = db.query(LabTestCatalog).count()
    if existing > 0:
        return {'status': 'already seeded', 'count': existing}
    return {'status': 'skip'}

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
def list_lab_requests(status: Optional[str] = None, patient_id: Optional[str] = None, admission_id: Optional[str] = None, db: Session = Depends(get_db), user: dict = Depends(require_roles(*LAB_VIEW_ROLES))):
    query = db.query(LabRequest)
    if status:
        query = query.filter(LabRequest.status == status)
    if patient_id:
        query = query.filter(LabRequest.patient_id == patient_id)
    if admission_id:
        query = query.filter(LabRequest.admission_id == admission_id)
    return query.order_by(LabRequest.created_at.desc()).limit(100).all()

@router.get('/critical-alerts', response_model=List[LabRequestOut])
def list_critical_alerts(db: Session = Depends(get_db), user: dict = Depends(require_roles(*CLINICAL_ROLES))):
    return db.query(LabRequest).filter(
        LabRequest.critical == True,
        LabRequest.status == 'released',
        LabRequest.acknowledged == False,
        LabRequest.ordered_by == user['user_id'],
    ).order_by(LabRequest.released_at.desc()).all()

@router.patch('/{lab_id}/acknowledge', response_model=LabRequestOut)
def acknowledge_critical(lab_id: str, db: Session = Depends(get_db), user: dict = Depends(require_roles(*CLINICAL_ROLES))):
    req = db.query(LabRequest).filter(LabRequest.id == lab_id).first()
    if not req:
        raise HTTPException(status_code=404, detail='Lab request not found')

    req.acknowledged = True
    req.acknowledged_at = datetime.utcnow()
    req.acknowledged_by = user['user_id']
    db.commit()
    db.refresh(req)
    return req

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

    abnormal = payload.abnormal
    critical = payload.critical
    reference_range = payload.reference_range

    catalog_entry = db.query(LabTestCatalog).filter(func.lower(LabTestCatalog.name) == func.lower(req.test_name)).first()
    if catalog_entry and catalog_entry.ref_low is not None and catalog_entry.ref_high is not None:
        try:
            numeric_value = float(payload.result_value)
            if not reference_range:
                reference_range = str(catalog_entry.ref_low) + '-' + str(catalog_entry.ref_high)
            if numeric_value < float(catalog_entry.ref_low) or numeric_value > float(catalog_entry.ref_high):
                abnormal = True
            if catalog_entry.critical_low is not None and numeric_value < float(catalog_entry.critical_low):
                critical = True
            if catalog_entry.critical_high is not None and numeric_value > float(catalog_entry.critical_high):
                critical = True
        except ValueError:
            pass

    req.result_value = payload.result_value
    req.result_unit = payload.result_unit or (catalog_entry.default_unit if catalog_entry else None)
    req.reference_range = reference_range
    req.abnormal = abnormal
    req.critical = critical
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
