from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import datetime

from app.core.database import get_db
from app.core.rbac import require_roles
from app.core.events import event_bus
from app.models.radiology_request import RadiologyRequest
from app.schemas.radiology import RadiologyRequestCreate, RadiologyReportEntry, RadiologyRequestOut

router = APIRouter(prefix='/radiology', tags=['radiology'])

CLINICAL_ROLES = ('doctor', 'clinical_officer')
RAD_VIEW_ROLES = ('doctor', 'clinical_officer', 'radiologist', 'nurse', 'management')

@router.post('/', response_model=RadiologyRequestOut)
def create_radiology_request(payload: RadiologyRequestCreate, db: Session = Depends(get_db), user: dict = Depends(require_roles(*CLINICAL_ROLES))):
    req = RadiologyRequest(**payload.model_dump(), ordered_by=user['user_id'], status='ordered')
    db.add(req)
    db.commit()
    db.refresh(req)

    event_bus.publish(
        event_type='radiology.requested',
        resource_type='radiology_request',
        resource_id=str(req.id),
        actor_id=user['user_id'],
        actor_role=user['role'],
        payload={'study_type': req.study_type, 'patient_id': str(req.patient_id)},
    )

    return req

@router.get('/', response_model=List[RadiologyRequestOut])
def list_radiology_requests(status: Optional[str] = None, patient_id: Optional[str] = None, admission_id: Optional[str] = None, db: Session = Depends(get_db), user: dict = Depends(require_roles(*RAD_VIEW_ROLES))):
    query = db.query(RadiologyRequest)
    if status:
        query = query.filter(RadiologyRequest.status == status)
    if patient_id:
        query = query.filter(RadiologyRequest.patient_id == patient_id)
    if admission_id:
        query = query.filter(RadiologyRequest.admission_id == admission_id)
    return query.order_by(RadiologyRequest.created_at.desc()).limit(100).all()

@router.get('/critical-alerts', response_model=List[RadiologyRequestOut])
def list_critical_alerts(db: Session = Depends(get_db), user: dict = Depends(require_roles(*CLINICAL_ROLES))):
    return db.query(RadiologyRequest).filter(
        RadiologyRequest.critical_finding == True,
        RadiologyRequest.status == 'released',
        RadiologyRequest.acknowledged == False,
        RadiologyRequest.ordered_by == user['user_id'],
    ).order_by(RadiologyRequest.released_at.desc()).all()

@router.patch('/{rad_id}/acknowledge', response_model=RadiologyRequestOut)
def acknowledge_critical(rad_id: str, db: Session = Depends(get_db), user: dict = Depends(require_roles(*CLINICAL_ROLES))):
    req = db.query(RadiologyRequest).filter(RadiologyRequest.id == rad_id).first()
    if not req:
        raise HTTPException(status_code=404, detail='Radiology request not found')

    req.acknowledged = True
    req.acknowledged_at = datetime.utcnow()
    req.acknowledged_by = user['user_id']
    db.commit()
    db.refresh(req)
    return req

@router.patch('/{rad_id}/schedule', response_model=RadiologyRequestOut)
def schedule_study(rad_id: str, db: Session = Depends(get_db), user: dict = Depends(require_roles('radiologist'))):
    req = db.query(RadiologyRequest).filter(RadiologyRequest.id == rad_id).first()
    if not req:
        raise HTTPException(status_code=404, detail='Radiology request not found')
    if req.status != 'ordered':
        raise HTTPException(status_code=400, detail='Study can only be scheduled for a newly ordered request')

    req.status = 'scheduled'
    req.scheduled_at = datetime.utcnow()
    req.scheduled_by = user['user_id']
    db.commit()
    db.refresh(req)

    event_bus.publish(
        event_type='radiology.scheduled',
        resource_type='radiology_request',
        resource_id=str(req.id),
        actor_id=user['user_id'],
        actor_role=user['role'],
        payload={'study_type': req.study_type},
    )

    return req

@router.patch('/{rad_id}/perform', response_model=RadiologyRequestOut)
def perform_study(rad_id: str, db: Session = Depends(get_db), user: dict = Depends(require_roles('radiologist'))):
    req = db.query(RadiologyRequest).filter(RadiologyRequest.id == rad_id).first()
    if not req:
        raise HTTPException(status_code=404, detail='Radiology request not found')
    if req.status != 'scheduled':
        raise HTTPException(status_code=400, detail='Study must be scheduled before it can be performed')

    req.status = 'performed'
    req.performed_at = datetime.utcnow()
    req.performed_by = user['user_id']
    db.commit()
    db.refresh(req)

    event_bus.publish(
        event_type='radiology.performed',
        resource_type='radiology_request',
        resource_id=str(req.id),
        actor_id=user['user_id'],
        actor_role=user['role'],
        payload={'study_type': req.study_type},
    )

    return req

@router.patch('/{rad_id}/report', response_model=RadiologyRequestOut)
def enter_report(rad_id: str, payload: RadiologyReportEntry, db: Session = Depends(get_db), user: dict = Depends(require_roles('radiologist'))):
    req = db.query(RadiologyRequest).filter(RadiologyRequest.id == rad_id).first()
    if not req:
        raise HTTPException(status_code=404, detail='Radiology request not found')
    if req.status != 'performed':
        raise HTTPException(status_code=400, detail='Study must be performed before a report can be entered')

    req.report_text = payload.report_text
    req.critical_finding = payload.critical_finding
    req.status = 'reported'
    req.reported_at = datetime.utcnow()
    req.reported_by = user['user_id']
    db.commit()
    db.refresh(req)

    event_bus.publish(
        event_type='radiology.report_entered',
        resource_type='radiology_request',
        resource_id=str(req.id),
        actor_id=user['user_id'],
        actor_role=user['role'],
        payload={'study_type': req.study_type, 'critical_finding': req.critical_finding},
    )

    return req

@router.patch('/{rad_id}/release', response_model=RadiologyRequestOut)
def release_report(rad_id: str, db: Session = Depends(get_db), user: dict = Depends(require_roles('radiologist'))):
    req = db.query(RadiologyRequest).filter(RadiologyRequest.id == rad_id).first()
    if not req:
        raise HTTPException(status_code=404, detail='Radiology request not found')
    if req.status != 'reported':
        raise HTTPException(status_code=400, detail='Report must be entered before it can be released')

    req.status = 'released'
    req.released_at = datetime.utcnow()
    req.released_by = user['user_id']
    db.commit()
    db.refresh(req)

    event_bus.publish(
        event_type='radiology.report_released' if not req.critical_finding else 'radiology.critical_finding_released',
        resource_type='radiology_request',
        resource_id=str(req.id),
        actor_id=user['user_id'],
        actor_role=user['role'],
        payload={'study_type': req.study_type, 'patient_id': str(req.patient_id), 'critical_finding': req.critical_finding},
    )

    return req

@router.patch('/{rad_id}/cancel', response_model=RadiologyRequestOut)
def cancel_radiology_request(rad_id: str, db: Session = Depends(get_db), user: dict = Depends(require_roles(*CLINICAL_ROLES, 'radiologist'))):
    req = db.query(RadiologyRequest).filter(RadiologyRequest.id == rad_id).first()
    if not req:
        raise HTTPException(status_code=404, detail='Radiology request not found')
    if req.status in ('released', 'cancelled'):
        raise HTTPException(status_code=400, detail='This request can no longer be cancelled')

    req.status = 'cancelled'
    db.commit()
    db.refresh(req)
    return req
