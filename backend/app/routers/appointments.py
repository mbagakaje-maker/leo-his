from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import date, time as time_type
from pydantic import BaseModel

from app.core.database import get_db
from app.core.deps import get_current_user
from app.core.events import event_bus
from app.models.appointment import Appointment
from app.models.encounter import Encounter
from app.schemas.appointment import AppointmentCreate, AppointmentOut

router = APIRouter(prefix='/appointments', tags=['appointments'])

BROAD_VISIBILITY_ROLES = ('reception', 'management', 'sys_admin')

class RescheduleRequest(BaseModel):
    appointment_date: date
    appointment_time: time_type

@router.post('/', response_model=AppointmentOut)
def create_appointment(payload: AppointmentCreate, db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    appt = Appointment(**payload.model_dump(), status='scheduled', created_by=user['user_id'])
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
def list_appointments(patient_id: str = None, status: str = None, db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    query = db.query(Appointment)
    if patient_id:
        query = query.filter(Appointment.patient_id == patient_id)
    elif user['role'] not in BROAD_VISIBILITY_ROLES:
        query = query.filter(Appointment.practitioner_id == user['user_id'])
    if status:
        query = query.filter(Appointment.status == status)
    return query.order_by(Appointment.appointment_date.desc(), Appointment.appointment_time.desc()).limit(100).all()

@router.patch('/{appointment_id}/check-in', response_model=AppointmentOut)
def check_in_appointment(appointment_id: str, db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    appt = db.query(Appointment).filter(Appointment.id == appointment_id).first()
    if not appt:
        raise HTTPException(status_code=404, detail='Appointment not found')
    if appt.status != 'scheduled':
        raise HTTPException(status_code=400, detail='Appointment is not in a scheduled state')

    appt.status = 'checked-in'
    db.commit()
    db.refresh(appt)

    encounter = Encounter(
        patient_id=appt.patient_id,
        department=appt.department,
        encounter_type='outpatient',
        visit_type='followup' if appt.type == 'followup' else 'new',
        priority='medium',
        clinician_id=appt.practitioner_id,
        status='in-progress',
    )
    db.add(encounter)
    db.commit()

    event_bus.publish(
        event_type='appointment.checked_in',
        resource_type='appointment',
        resource_id=str(appt.id),
        actor_id=user['user_id'],
        actor_role=user['role'],
        payload={'patient_id': str(appt.patient_id), 'department': appt.department},
    )

    return appt

@router.patch('/{appointment_id}/reschedule', response_model=AppointmentOut)
def reschedule_appointment(appointment_id: str, payload: RescheduleRequest, db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    appt = db.query(Appointment).filter(Appointment.id == appointment_id).first()
    if not appt:
        raise HTTPException(status_code=404, detail='Appointment not found')
    if appt.status not in ('scheduled',):
        raise HTTPException(status_code=400, detail='Only scheduled appointments can be rescheduled')

    appt.appointment_date = payload.appointment_date
    appt.appointment_time = payload.appointment_time
    db.commit()
    db.refresh(appt)

    event_bus.publish(
        event_type='appointment.rescheduled',
        resource_type='appointment',
        resource_id=str(appt.id),
        actor_id=user['user_id'],
        actor_role=user['role'],
        payload={'new_date': str(appt.appointment_date), 'new_time': str(appt.appointment_time)},
    )

    return appt

@router.patch('/{appointment_id}/cancel', response_model=AppointmentOut)
def cancel_appointment(appointment_id: str, db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    appt = db.query(Appointment).filter(Appointment.id == appointment_id).first()
    if not appt:
        raise HTTPException(status_code=404, detail='Appointment not found')
    if appt.status not in ('scheduled',):
        raise HTTPException(status_code=400, detail='Only scheduled appointments can be cancelled')

    appt.status = 'cancelled'
    db.commit()
    db.refresh(appt)

    event_bus.publish(
        event_type='appointment.cancelled',
        resource_type='appointment',
        resource_id=str(appt.id),
        actor_id=user['user_id'],
        actor_role=user['role'],
        payload={},
    )

    return appt

@router.patch('/{appointment_id}/no-show', response_model=AppointmentOut)
def mark_no_show(appointment_id: str, db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    appt = db.query(Appointment).filter(Appointment.id == appointment_id).first()
    if not appt:
        raise HTTPException(status_code=404, detail='Appointment not found')
    if appt.status not in ('scheduled',):
        raise HTTPException(status_code=400, detail='Only scheduled appointments can be marked as no-show')

    appt.status = 'no-show'
    db.commit()
    db.refresh(appt)

    event_bus.publish(
        event_type='appointment.no_show',
        resource_type='appointment',
        resource_id=str(appt.id),
        actor_id=user['user_id'],
        actor_role=user['role'],
        payload={},
    )

    return appt
