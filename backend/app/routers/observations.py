from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from typing import List

from app.core.database import get_db
from app.core.rbac import require_roles
from app.core.events import event_bus
from app.models.observation import Observation
from app.schemas.observation import ObservationCreate, ObservationOut

router = APIRouter(prefix='/observations', tags=['observations'])

@router.post('/', response_model=ObservationOut)
def record_observation(payload: ObservationCreate, db: Session = Depends(get_db), user: dict = Depends(require_roles('doctor', 'clinical_officer', 'nurse'))):
    obs = Observation(**payload.model_dump())
    db.add(obs)
    db.commit()
    db.refresh(obs)

    event_bus.publish(
        event_type='observation.recorded',
        resource_type='observation',
        resource_id=str(obs.id),
        actor_id=user['user_id'],
        actor_role=user['role'],
        payload={'code': obs.code, 'value': obs.value, 'abnormal': obs.abnormal},
    )

    return obs

@router.get('/', response_model=List[ObservationOut])
def list_observations(encounter_id: str = None, patient_id: str = None, db: Session = Depends(get_db), user: dict = Depends(require_roles('doctor', 'clinical_officer', 'nurse', 'management'))):
    query = db.query(Observation)
    if encounter_id:
        query = query.filter(Observation.encounter_id == encounter_id)
    if patient_id:
        query = query.filter(Observation.patient_id == patient_id)
    return query.order_by(Observation.observed_at.desc()).all()
