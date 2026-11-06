from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import Optional
from datetime import datetime, timedelta

from app.core.database import get_db
from app.core.rbac import require_roles
from app.models.hr import Staff, LeaveType, LeaveRequest, LeaveAdjustment, PublicHoliday, ShiftTemplate, RosterEntry
from app.schemas.hr import LeaveTypeUpdate, LeaveRequestCreate, DecisionRequest, LeaveAdjustmentCreate, HolidayCreate
from app.services.hr import (
    HR_OPS, HR_VIEW, LEAVE_APPROVERS, ALL_ROLES, emit, today_eat, iso, months_between, cycle_bounds, holiday_dates,
    count_leave_days, leave_balance, effective_available, pay_split, find_staff_for_user, leave_to_dict,
)

router = APIRouter(prefix='/hr', tags=['hr-leave'])

LEAVE_TYPE_DEFAULTS = [
    dict(code='ANNUAL', name='Annual leave', entitlement_days=28, cycle_months=12, day_count_mode='calendar', paid=True,
         gender='any', min_service_months=6, is_statutory=True,
         description='28 consecutive days per 12-month leave cycle. Weekends and public holidays inside the period count.'),
    dict(code='SICK', name='Sick leave', entitlement_days=126, cycle_months=36, day_count_mode='calendar', paid=True,
         full_pay_days=63, gender='any', certificate_after_days=2, is_statutory=True,
         description='126 days per 36-month cycle: first 63 days at full pay, next 63 at half pay. Medical certificate required.'),
    dict(code='MATERNITY', name='Maternity leave', entitlement_days=84, extended_entitlement_days=100, cycle_months=12,
         day_count_mode='calendar', paid=True, gender='female', certificate_after_days=0, is_statutory=True,
         description='84 days, or 100 days for multiple births. Full pay.'),
    dict(code='PATERNITY', name='Paternity leave', entitlement_days=3, cycle_months=12, day_count_mode='calendar',
         paid=True, gender='male', is_statutory=True, description='3 days of paid leave.'),
    dict(code='COMPASSIONATE', name='Compassionate / family responsibility leave', entitlement_days=4, cycle_months=12,
         day_count_mode='calendar', paid=True, gender='any', is_statutory=True,
         description='4 days per year for the death or serious illness of an immediate family member.'),
    dict(code='STUDY', name='Study / examination leave', entitlement_days=10, cycle_months=12, day_count_mode='working',
         paid=True, gender='any', is_statutory=False, description='Facility policy, not statute. Edit to match your HR policy.'),
    dict(code='UNPAID', name='Unpaid leave', entitlement_days=None, cycle_months=12, day_count_mode='calendar',
         paid=False, gender='any', is_statutory=False, description='Facility policy. Unlimited, unpaid, needs approval.'),
]

SHIFT_DEFAULTS = [
    ('M', 'Morning', '07:00', '15:00', False, False),
    ('E', 'Evening', '15:00', '23:00', False, False),
    ('N', 'Night', '23:00', '07:00', True, False),
    ('OC', 'On call', '17:00', '07:00', True, True),
]

FIXED_HOLIDAYS = [
    (1, 1, "New Year's Day"), (1, 12, 'Zanzibar Revolution Day'), (4, 7, 'Karume Day'), (4, 26, 'Union Day'),
    (5, 1, 'Labour Day'), (7, 7, 'Saba Saba Day'), (8, 8, 'Nane Nane Day'), (10, 14, 'Nyerere Day'),
    (12, 9, 'Independence Day'), (12, 25, 'Christmas Day'), (12, 26, 'Boxing Day'),
]


def to_time(text):
    from datetime import time
    hours, minutes = text.split(':')
    return time(int(hours), int(minutes))


@router.post('/setup/seed-defaults')
def seed_defaults(db: Session = Depends(get_db), user: dict = Depends(require_roles('hr', 'sys_admin'))):
    added_types = 0
    for item in LEAVE_TYPE_DEFAULTS:
        if not db.query(LeaveType).filter(LeaveType.code == item['code']).first():
            db.add(LeaveType(**item))
            added_types += 1
    added_shifts = 0
    for code, name, start, end, night, oncall in SHIFT_DEFAULTS:
        if not db.query(ShiftTemplate).filter(ShiftTemplate.code == code).first():
            db.add(ShiftTemplate(code=code, name=name, start_time=to_time(start), end_time=to_time(end), is_night=night, is_oncall=oncall))
            added_shifts += 1
    added_holidays = 0
    year = today_eat().year
    from datetime import date
    for y in (year, year + 1):
        for month, day, name in FIXED_HOLIDAYS:
            d = date(y, month, day)
            if not db.query(PublicHoliday).filter(PublicHoliday.date == d).first():
                db.add(PublicHoliday(date=d, name=name, source='seed'))
                added_holidays += 1
    db.commit()
    emit('hr.defaults_loaded', 'hr_setup', 'defaults', user, {'leave_types': added_types, 'shifts': added_shifts, 'holidays': added_holidays})
    return {'leave_types': added_types, 'shifts': added_shifts, 'holidays': added_holidays}


def type_to_dict(t):
    return {
        'id': str(t.id), 'code': t.code, 'name': t.name, 'entitlement_days': t.entitlement_days,
        'extended_entitlement_days': t.extended_entitlement_days, 'cycle_months': t.cycle_months,
        'day_count_mode': t.day_count_mode, 'paid': bool(t.paid), 'full_pay_days': t.full_pay_days,
        'gender': t.gender, 'certificate_after_days': t.certificate_after_days,
        'min_service_months': t.min_service_months, 'is_statutory': bool(t.is_statutory),
        'is_active': bool(t.is_active), 'description': t.description,
    }


@router.get('/leave-types')
def list_leave_types(include_inactive: bool = False, db: Session = Depends(get_db), user: dict = Depends(require_roles(*ALL_ROLES))):
    query = db.query(LeaveType)
    if not include_inactive:
        query = query.filter(LeaveType.is_active == True)
    return [type_to_dict(t) for t in query.order_by(LeaveType.name).all()]


@router.patch('/leave-types/{type_id}')
def update_leave_type(type_id: str, payload: LeaveTypeUpdate, db: Session = Depends(get_db), user: dict = Depends(require_roles(*HR_OPS))):
    ltype = db.query(LeaveType).filter(LeaveType.id == type_id).first()
    if not ltype:
        raise HTTPException(status_code=404, detail='Leave type not found')
    data = payload.model_dump(exclude_unset=True)
    if data.get('day_count_mode') is not None and data['day_count_mode'] not in ('calendar', 'working'):
        raise HTTPException(status_code=400, detail='Day count mode must be calendar or working')
    for key, value in data.items():
        setattr(ltype, key, value)
    db.commit()
    emit('leave_type.updated', 'leave_type', ltype.id, user, {'code': ltype.code, 'changes': list(data.keys())})
    return type_to_dict(ltype)


# ---------- Holidays ----------

@router.get('/holidays')
def list_holidays(year: Optional[int] = None, db: Session = Depends(get_db), user: dict = Depends(require_roles(*ALL_ROLES))):
    from datetime import date
    y = year or today_eat().year
    rows = db.query(PublicHoliday).filter(PublicHoliday.date >= date(y, 1, 1), PublicHoliday.date <= date(y, 12, 31)).order_by(PublicHoliday.date).all()
    return [{'id': str(h.id), 'date': iso(h.date), 'name': h.name, 'source': h.source} for h in rows]


@router.post('/holidays')
def add_holiday(payload: HolidayCreate, db: Session = Depends(get_db), user: dict = Depends(require_roles(*HR_OPS))):
    if db.query(PublicHoliday).filter(PublicHoliday.date == payload.date).first():
        raise HTTPException(status_code=400, detail='A holiday is already set for this date')
    h = PublicHoliday(date=payload.date, name=payload.name.strip(), source='manual')
    db.add(h)
    db.commit()
    emit('holiday.added', 'public_holiday', h.id, user, {'date': iso(h.date), 'name': h.name})
    return {'id': str(h.id), 'date': iso(h.date), 'name': h.name, 'source': h.source}


@router.delete('/holidays/{holiday_id}')
def delete_holiday(holiday_id: str, db: Session = Depends(get_db), user: dict = Depends(require_roles(*HR_OPS))):
    h = db.query(PublicHoliday).filter(PublicHoliday.id == holiday_id).first()
    if not h:
        raise HTTPException(status_code=404, detail='Holiday not found')
    emit('holiday.deleted', 'public_holiday', h.id, user, {'date': iso(h.date), 'name': h.name})
    db.delete(h)
    db.commit()
    return {'deleted': True}


# ---------- Balances and requests ----------

def applicable(ltype, staff):
    return ltype.gender in (None, 'any') or ltype.gender == staff.gender


@router.get('/leave/balances')
def leave_balances(staff_id: Optional[str] = None, db: Session = Depends(get_db), user: dict = Depends(require_roles(*ALL_ROLES))):
    if staff_id:
        if user['role'] not in HR_VIEW:
            raise HTTPException(status_code=403, detail='You can only view your own leave balance')
        staff = db.query(Staff).filter(Staff.id == staff_id).first()
    else:
        staff = find_staff_for_user(db, user)
    if not staff:
        raise HTTPException(status_code=400, detail='No staff record found. Your account may not be linked to a staff record yet.')
    today = today_eat()
    types = db.query(LeaveType).filter(LeaveType.is_active == True).order_by(LeaveType.name).all()
    return {
        'staff_id': str(staff.id),
        'staff_name': staff.first_name + ' ' + staff.last_name,
        'balances': [leave_balance(db, staff, t, today) for t in types if applicable(t, staff)],
    }


def overlapping(db, staff_id, start, end, exclude_id=None):
    query = db.query(LeaveRequest).filter(
        LeaveRequest.staff_id == staff_id,
        LeaveRequest.status.in_(['pending', 'approved']),
        LeaveRequest.start_date <= end,
        LeaveRequest.end_date >= start,
    )
    if exclude_id is not None:
        query = query.filter(LeaveRequest.id != exclude_id)
    return query.first()


@router.post('/leave/requests')
def create_leave_request(payload: LeaveRequestCreate, db: Session = Depends(get_db), user: dict = Depends(require_roles(*ALL_ROLES))):
    if payload.staff_id is not None:
        if user['role'] not in HR_OPS:
            raise HTTPException(status_code=403, detail='Only HR can submit leave on behalf of another employee')
        staff = db.query(Staff).filter(Staff.id == payload.staff_id).first()
        if not staff:
            raise HTTPException(status_code=404, detail='Staff record not found')
    else:
        staff = find_staff_for_user(db, user)
        if not staff:
            raise HTTPException(status_code=400, detail='Your account is not linked to a staff record. Ask HR to link it.')
    if staff.status != 'active':
        raise HTTPException(status_code=400, detail='Only active staff can request leave')

    ltype = db.query(LeaveType).filter(LeaveType.id == payload.leave_type_id, LeaveType.is_active == True).first()
    if not ltype:
        raise HTTPException(status_code=404, detail='Leave type not found')
    is_hr = user['role'] in HR_OPS
    today = today_eat()

    if payload.end_date < payload.start_date:
        raise HTTPException(status_code=400, detail='The end date cannot be before the start date')
    if payload.start_date < today - timedelta(days=30):
        raise HTTPException(status_code=400, detail='Leave cannot start more than 30 days in the past')
    if payload.start_date < today and ltype.code not in ('SICK', 'COMPASSIONATE') and not is_hr:
        raise HTTPException(status_code=400, detail='This leave must start today or later')
    if not applicable(ltype, staff):
        raise HTTPException(status_code=400, detail=ltype.name + ' does not apply to this employee')
    if ltype.min_service_months and months_between(staff.started_at, payload.start_date) < int(ltype.min_service_months) and not is_hr:
        raise HTTPException(status_code=400, detail=ltype.name + ' is available after ' + str(ltype.min_service_months) + ' months of service. Ask HR for an exception.')

    holidays = holiday_dates(db, payload.start_date, payload.end_date)
    days = count_leave_days(payload.start_date, payload.end_date, ltype.day_count_mode, holidays)
    if days < 1:
        raise HTTPException(status_code=400, detail='The selected dates contain no leave days (weekends and public holidays are not counted for this leave type)')
    if overlapping(db, staff.id, payload.start_date, payload.end_date):
        raise HTTPException(status_code=400, detail='This overlaps another pending or approved leave request')

    balance = leave_balance(db, staff, ltype, payload.start_date)
    available = effective_available(balance, ltype, payload.multiple_birth)
    if available is not None and days > available:
        raise HTTPException(status_code=400, detail='Not enough ' + ltype.name.lower() + ' balance: ' + str(days) + ' day(s) requested, ' + str(max(available, 0)) + ' available')
    if ltype.certificate_after_days is not None and days > int(ltype.certificate_after_days):
        if not (payload.medical_certificate_ref and payload.medical_certificate_ref.strip()):
            raise HTTPException(status_code=400, detail='A medical certificate reference is required for this leave')

    req = LeaveRequest(
        staff_id=staff.id, leave_type_id=ltype.id, leave_type_code=ltype.code,
        start_date=payload.start_date, end_date=payload.end_date, days=days,
        reason=payload.reason, medical_certificate_ref=(payload.medical_certificate_ref or '').strip() or None,
        multiple_birth=payload.multiple_birth, status='pending', requested_by=user['user_id'],
    )
    db.add(req)
    db.commit()
    db.refresh(req)
    emit('leave.requested', 'leave_request', req.id, user, {'employee_id': staff.employee_id, 'type': ltype.code, 'days': days})
    return leave_to_dict(req, staff.first_name + ' ' + staff.last_name, ltype.name)


@router.get('/leave/requests')
def list_leave_requests(status: Optional[str] = None, staff_id: Optional[str] = None, db: Session = Depends(get_db),
                        user: dict = Depends(require_roles(*ALL_ROLES))):
    query = db.query(LeaveRequest)
    if user['role'] not in HR_VIEW:
        own = find_staff_for_user(db, user)
        if not own:
            return []
        query = query.filter(LeaveRequest.staff_id == own.id)
    elif staff_id:
        query = query.filter(LeaveRequest.staff_id == staff_id)
    if status:
        query = query.filter(LeaveRequest.status == status)
    rows = query.order_by(LeaveRequest.created_at.desc()).limit(300).all()
    staff_map = {str(s.id): s for s in db.query(Staff).filter(Staff.id.in_([r.staff_id for r in rows])).all()} if rows else {}
    type_map = {str(t.id): t.name for t in db.query(LeaveType).all()}
    out = []
    for r in rows:
        s = staff_map.get(str(r.staff_id))
        out.append(leave_to_dict(r, (s.first_name + ' ' + s.last_name) if s else None, type_map.get(str(r.leave_type_id))))
    return out


def get_request_or_404(db, req_id):
    req = db.query(LeaveRequest).filter(LeaveRequest.id == req_id).first()
    if not req:
        raise HTTPException(status_code=404, detail='Leave request not found')
    return req


@router.patch('/leave/requests/{req_id}/approve')
def approve_leave(req_id: str, payload: DecisionRequest, db: Session = Depends(get_db), user: dict = Depends(require_roles(*LEAVE_APPROVERS))):
    req = get_request_or_404(db, req_id)
    if req.status != 'pending':
        raise HTTPException(status_code=400, detail='Only pending requests can be approved')
    staff = db.query(Staff).filter(Staff.id == req.staff_id).first()
    own = find_staff_for_user(db, user)
    if own is not None and own.id == staff.id:
        raise HTTPException(status_code=403, detail='You cannot approve your own leave request')
    if (staff.department == 'HR' or staff.cadre == 'human_resources') and user['role'] != 'management':
        raise HTTPException(status_code=403, detail='Leave for HR staff must be approved by management')
    ltype = db.query(LeaveType).filter(LeaveType.id == req.leave_type_id).first()
    if overlapping(db, staff.id, req.start_date, req.end_date, exclude_id=req.id):
        raise HTTPException(status_code=400, detail='This now overlaps another leave request')

    balance = leave_balance(db, staff, ltype, req.start_date, exclude_request_id=req.id)
    available = effective_available(balance, ltype, req.multiple_birth)
    if available is not None and req.days > available:
        raise HTTPException(status_code=400, detail='The balance is no longer sufficient (' + str(max(available, 0)) + ' day(s) available)')

    full, half, unpaid = pay_split(ltype, req.days, balance['used'])
    req.full_pay_days, req.half_pay_days, req.unpaid_days = full, half, unpaid
    req.status = 'approved'
    req.approved_by = user['user_id']
    req.decided_at = datetime.utcnow()
    req.decision_note = payload.note
    released = db.query(RosterEntry).filter(
        RosterEntry.staff_id == staff.id, RosterEntry.date >= req.start_date, RosterEntry.date <= req.end_date,
    ).delete(synchronize_session=False)
    db.commit()
    emit('leave.approved', 'leave_request', req.id, user, {'employee_id': staff.employee_id, 'type': req.leave_type_code, 'days': req.days})
    out = leave_to_dict(req, staff.first_name + ' ' + staff.last_name, ltype.name)
    out['roster_slots_released'] = released
    return out


@router.patch('/leave/requests/{req_id}/reject')
def reject_leave(req_id: str, payload: DecisionRequest, db: Session = Depends(get_db), user: dict = Depends(require_roles(*LEAVE_APPROVERS))):
    req = get_request_or_404(db, req_id)
    if req.status != 'pending':
        raise HTTPException(status_code=400, detail='Only pending requests can be rejected')
    if not (payload.note and payload.note.strip()):
        raise HTTPException(status_code=400, detail='A reason is required to reject leave')
    staff = db.query(Staff).filter(Staff.id == req.staff_id).first()
    own = find_staff_for_user(db, user)
    if own is not None and own.id == staff.id:
        raise HTTPException(status_code=403, detail='You cannot decide your own leave request')
    req.status = 'rejected'
    req.approved_by = user['user_id']
    req.decided_at = datetime.utcnow()
    req.decision_note = payload.note.strip()
    db.commit()
    emit('leave.rejected', 'leave_request', req.id, user, {'employee_id': staff.employee_id, 'reason': req.decision_note})
    return leave_to_dict(req, staff.first_name + ' ' + staff.last_name)


@router.patch('/leave/requests/{req_id}/cancel')
def cancel_leave(req_id: str, db: Session = Depends(get_db), user: dict = Depends(require_roles(*ALL_ROLES))):
    req = get_request_or_404(db, req_id)
    if req.status not in ('pending', 'approved'):
        raise HTTPException(status_code=400, detail='This request can no longer be cancelled')
    own = find_staff_for_user(db, user)
    is_owner = own is not None and own.id == req.staff_id
    if not (is_owner or user['role'] in HR_OPS):
        raise HTTPException(status_code=403, detail='Only the employee or HR can cancel this request')
    if req.status == 'approved' and req.start_date <= today_eat() and user['role'] not in HR_OPS:
        raise HTTPException(status_code=400, detail='Leave that has already started can only be cancelled by HR')
    req.status = 'cancelled'
    req.decided_at = datetime.utcnow()
    db.commit()
    emit('leave.cancelled', 'leave_request', req.id, user, {'type': req.leave_type_code, 'days': req.days})
    return leave_to_dict(req)


@router.post('/leave/adjustments')
def adjust_leave(payload: LeaveAdjustmentCreate, db: Session = Depends(get_db), user: dict = Depends(require_roles(*HR_OPS))):
    if payload.days == 0:
        raise HTTPException(status_code=400, detail='Enter a non-zero number of days')
    staff = db.query(Staff).filter(Staff.id == payload.staff_id).first()
    ltype = db.query(LeaveType).filter(LeaveType.id == payload.leave_type_id).first()
    if not staff or not ltype:
        raise HTTPException(status_code=404, detail='Staff or leave type not found')
    start, _end = cycle_bounds(staff.started_at, ltype.cycle_months, today_eat())
    db.add(LeaveAdjustment(staff_id=staff.id, leave_type_id=ltype.id, cycle_start=start, days=payload.days,
                           reason=payload.reason.strip(), created_by=user['user_id']))
    db.commit()
    emit('leave.adjusted', 'leave_adjustment', staff.id, user, {'employee_id': staff.employee_id, 'type': ltype.code, 'days': payload.days, 'reason': payload.reason})
    return leave_balance(db, staff, ltype, today_eat())
