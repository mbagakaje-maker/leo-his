from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import datetime

from app.core.database import get_db
from app.core.rbac import require_roles
from app.core.events import event_bus
from app.models.encounter import Encounter
from app.schemas.encounter import EncounterCreate, EncounterClose, EncounterOut

router = APIRouter(prefix='/encounters', tags=['encounters'])

CLINICAL_ROLES = ('doctor', 'clinical_officer')

PRIORITY_ORDER = {'critical': 0, 'high': 1, 'medium': 2, 'low': 3}

@router.post('/', response_model=EncounterOut)
def start_encounter(payload: EncounterCreate, db: Session = Depends(get_db), user: dict = Depends(require_roles(*CLINICAL_ROLES, 'nurse', 'reception'))):
    encounter = Encounter(
        patient_id=payload.patient_id,
        department=payload.department,
        encounter_type=payload.encounter_type,
        visit_type=payload.visit_type,
        priority=payload.priority,
        room=payload.room,
        clinician_id=user['user_id'],
        status='in-progress',
    )
    db.add(encounter)
    db.commit()
    db.refresh(encounter)

    event_bus.publish(
        event_type='encounter.started',
        resource_type='encounter',
        resource_id=str(encounter.id),
        actor_id=user['user_id'],
        actor_role=user['role'],
        payload={'patient_id': str(encounter.patient_id), 'department': encounter.department, 'priority': encounter.priority},
    )

    return encounter

@router.get('/', response_model=List[EncounterOut])
def list_encounters(patient_id: Optional[str] = None, status: Optional[str] = None, db: Session = Depends(get_db), user: dict = Depends(require_roles(*CLINICAL_ROLES, 'nurse', 'management', 'reception'))):
    query = db.query(Encounter)
    if patient_id:
        query = query.filter(Encounter.patient_id == patient_id)
    if status:
        query = query.filter(Encounter.status == status)
    results = query.order_by(Encounter.started_at.desc()).limit(100).all()
    results.sort(key=lambda e: (PRIORITY_ORDER.get(e.priority, 2), e.started_at))
    return results

@router.get('/{encounter_id}', response_model=EncounterOut)
def get_encounter(encounter_id: str, db: Session = Depends(get_db), user: dict = Depends(require_roles(*CLINICAL_ROLES, 'nurse', 'management', 'reception'))):
    encounter = db.query(Encounter).filter(Encounter.id == encounter_id).first()
    if not encounter:
        raise HTTPException(status_code=404, detail='Encounter not found')
    return encounter

@router.patch('/{encounter_id}/close', response_model=EncounterOut)
def close_encounter(encounter_id: str, payload: EncounterClose, db: Session = Depends(get_db), user: dict = Depends(require_roles(*CLINICAL_ROLES))):
    encounter = db.query(Encounter).filter(Encounter.id == encounter_id).first()
    if not encounter:
        raise HTTPException(status_code=404, detail='Encounter not found')

    encounter.subjective = payload.subjective
    encounter.objective_notes = payload.objective_notes
    encounter.assessment = payload.assessment
    encounter.diagnosis = payload.diagnosis
    encounter.diagnosis_code = payload.diagnosis_code
    encounter.plan = payload.plan
    encounter.status = payload.status
    encounter.ended_at = datetime.utcnow()
    db.commit()
    db.refresh(encounter)

    event_bus.publish(
        event_type='encounter.completed',
        resource_type='encounter',
        resource_id=str(encounter.id),
        actor_id=user['user_id'],
        actor_role=user['role'],
        payload={'diagnosis': encounter.diagnosis, 'status': encounter.status},
    )

    return encounter
