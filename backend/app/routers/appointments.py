from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from typing import List

from app.core.database import get_db
from app.core.deps import get_current_user
from app.core.events import event_bus
from app.models.appointment import Appointment
from app.schemas.appointment import AppointmentCreate, AppointmentOut

router = APIRouter(prefix='/appointments', tags=['appointments'])

@router.post('/', response_model=AppointmentOut)
def create_appointment(payload: AppointmentCreate, db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    appt = Appointment(**payload.model_dump(), status='scheduled')
    db.add(appt)
    db.commit()
    db.refresh(appt)

    event_bus.publish(
        event_type='appointment.created',
        resource_type='appointment',
        resource_id=str(appt.id),
        actor_id=user['user_id'],
        actor_role=user['role'],
        payload={'department': appt.department, 'appointment_date': str(appt.appointment_date)},
    )

    return appt

@router.get('/', response_model=List[AppointmentOut])
def list_appointments(patient_id: str = None, db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    query = db.query(Appointment)
    if patient_id:
        query = query.filter(Appointment.patient_id == patient_id)
    return query.order_by(Appointment.appointment_date.desc()).limit(100).all()
