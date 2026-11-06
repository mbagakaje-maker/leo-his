from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from typing import Optional
from datetime import date, datetime, timedelta

from app.core.database import get_db
from app.core.rbac import require_roles
from app.models.hr import Staff, StaffCredential, ShiftTemplate, RosterEntry, Attendance, PublicHoliday
from app.schemas.hr import AttendanceSave, RosterSet, ShiftCreate, ShiftUpdate
from app.services.hr import (
    HR_OPS, HR_VIEW, ATTENDANCE_STATUSES, CLINICAL_CADRES, REST_HOURS_MIN, WEEKLY_HOURS_MAX, LATE_GRACE_MINUTES,
    emit, today_eat, iso, licence_status, approved_leave_days, shift_bounds, shift_hours,
)

router = APIRouter(prefix='/hr', tags=['hr-attendance'])


def shift_to_dict(s):
    return {
        'id': str(s.id), 'code': s.code, 'name': s.name,
        'start_time': s.start_time.strftime('%H:%M'), 'end_time': s.end_time.strftime('%H:%M'),
        'is_night': bool(s.is_night), 'is_oncall': bool(s.is_oncall), 'is_active': bool(s.is_active),
        'hours': round(shift_hours(s), 1),
    }


def hhmm(t):
    return t.strftime('%H:%M') if t is not None else None


@router.get('/shifts')
def list_shifts(include_inactive: bool = False, db: Session = Depends(get_db), user: dict = Depends(require_roles(*HR_VIEW))):
    query = db.query(ShiftTemplate)
    if not include_inactive:
        query = query.filter(ShiftTemplate.is_active == True)
    return [shift_to_dict(s) for s in query.order_by(ShiftTemplate.start_time).all()]


@router.post('/shifts')
def create_shift(payload: ShiftCreate, db: Session = Depends(get_db), user: dict = Depends(require_roles(*HR_OPS))):
    code = payload.code.strip().upper()
    if db.query(ShiftTemplate).filter(ShiftTemplate.code == code).first():
        raise HTTPException(status_code=400, detail='A shift with this code already exists')
    if payload.start_time == payload.end_time:
        raise HTTPException(status_code=400, detail='Start and end time cannot be the same')
    shift = ShiftTemplate(code=code, name=payload.name.strip(), start_time=payload.start_time, end_time=payload.end_time,
                          is_night=payload.is_night, is_oncall=payload.is_oncall)
    db.add(shift)
    db.commit()
    db.refresh(shift)
    emit('shift.created', 'shift_template', shift.id, user, {'code': code})
    return shift_to_dict(shift)


@router.patch('/shifts/{shift_id}')
def update_shift(shift_id: str, payload: ShiftUpdate, db: Session = Depends(get_db), user: dict = Depends(require_roles(*HR_OPS))):
    shift = db.query(ShiftTemplate).filter(ShiftTemplate.id == shift_id).first()
    if not shift:
        raise HTTPException(status_code=404, detail='Shift not found')
    shift.is_active = payload.is_active
    db.commit()
    return shift_to_dict(shift)


# ---------- Daily attendance register ----------

def staff_on_date(db, d, department=None):
    query = db.query(Staff).filter(Staff.status != 'terminated', Staff.started_at <= d)
    if department:
        query = query.filter(Staff.department == department)
    return [s for s in query.order_by(Staff.first_name, Staff.last_name).all() if s.ended_at is None or s.ended_at >= d]


@router.get('/attendance/register')
def get_register(register_date: date = Query(..., alias='date'), department: Optional[str] = None,
                 db: Session = Depends(get_db), user: dict = Depends(require_roles(*HR_VIEW))):
    staff = staff_on_date(db, register_date, department)
    ids = [s.id for s in staff]
    holiday = db.query(PublicHoliday).filter(PublicHoliday.date == register_date).first()
    marks = {}
    rosters = {}
    shifts = {s.id: s for s in db.query(ShiftTemplate).all()}
    if ids:
        marks = {str(a.staff_id): a for a in db.query(Attendance).filter(Attendance.staff_id.in_(ids), Attendance.date == register_date).all()}
        rosters = {str(r.staff_id): r for r in db.query(RosterEntry).filter(RosterEntry.staff_id.in_(ids), RosterEntry.date == register_date).all()}
    leave = approved_leave_days(db, ids, register_date, register_date)

    rows = []
    for s in staff:
        key = str(s.id)
        mark = marks.get(key)
        roster = rosters.get(key)
        shift = shifts.get(roster.shift_id) if roster else None
        rows.append({
            'staff_id': key,
            'employee_id': s.employee_id,
            'name': s.first_name + ' ' + s.last_name,
            'department': s.department,
            'job_title': s.job_title,
            'shift_code': shift.code if shift else None,
            'shift_start': hhmm(shift.start_time) if shift else None,
            'on_leave': (key, register_date) in leave,
            'leave_type': leave.get((key, register_date)),
            'status': mark.status if mark else None,
            'check_in': hhmm(mark.check_in) if mark else None,
            'check_out': hhmm(mark.check_out) if mark else None,
            'hours_worked': float(mark.hours_worked) if (mark and mark.hours_worked is not None) else None,
            'notes': mark.notes if mark else None,
        })
    return {'date': register_date.isoformat(), 'holiday': holiday.name if holiday else None, 'rows': rows}


@router.post('/attendance/register')
def save_register(payload: AttendanceSave, db: Session = Depends(get_db), user: dict = Depends(require_roles(*HR_OPS))):
    today = today_eat()
    d = payload.work_date
    if d > today:
        raise HTTPException(status_code=400, detail='Attendance cannot be recorded for a future date')
    if d < today - timedelta(days=31):
        raise HTTPException(status_code=400, detail='Attendance older than 31 days is locked')
    if not payload.entries:
        raise HTTPException(status_code=400, detail='There is nothing to save')

    ids = [e.staff_id for e in payload.entries]
    staff_map = {str(s.id): s for s in db.query(Staff).filter(Staff.id.in_(ids)).all()}
    shifts = {s.id: s for s in db.query(ShiftTemplate).all()}
    rosters = {str(r.staff_id): r for r in db.query(RosterEntry).filter(RosterEntry.staff_id.in_(ids), RosterEntry.date == d).all()}
    leave = approved_leave_days(db, ids, d, d)
    existing = {str(a.staff_id): a for a in db.query(Attendance).filter(Attendance.staff_id.in_(ids), Attendance.date == d).all()}

    saved = corrected = auto_late = forced_leave = 0
    for e in payload.entries:
        key = str(e.staff_id)
        staff = staff_map.get(key)
        if staff is None:
            raise HTTPException(status_code=404, detail='Staff record not found')
        if staff.status == 'terminated':
            raise HTTPException(status_code=400, detail=staff.first_name + ' ' + staff.last_name + ' has left the organisation')
        status = e.status
        if status not in ATTENDANCE_STATUSES:
            raise HTTPException(status_code=400, detail='Unknown attendance status: ' + str(status))

        check_in, check_out = e.check_in, e.check_out
        if (key, d) in leave:
            if status != 'leave':
                forced_leave += 1
            status, check_in, check_out = 'leave', None, None
        elif status == 'leave':
            raise HTTPException(status_code=400, detail=staff.first_name + ' ' + staff.last_name + ' has no approved leave on this date')

        roster = rosters.get(key)
        shift = shifts.get(roster.shift_id) if roster else None
        if status == 'present' and check_in is not None and shift is not None:
            if datetime.combine(d, check_in) > datetime.combine(d, shift.start_time) + timedelta(minutes=LATE_GRACE_MINUTES):
                status = 'late'
                auto_late += 1
        if status in ('absent', 'leave'):
            check_in, check_out = None, None

        hours = None
        if check_in is not None and check_out is not None:
            start = datetime.combine(d, check_in)
            end = datetime.combine(d, check_out)
            if end <= start:
                end += timedelta(days=1)
            hours = round((end - start).total_seconds() / 3600.0, 2)

        row = existing.get(key)
        if row is None:
            db.add(Attendance(staff_id=staff.id, date=d, status=status, check_in=check_in, check_out=check_out,
                              hours_worked=hours, shift_code=shift.code if shift else None, notes=e.notes,
                              recorded_by=user['user_id']))
        else:
            if row.status != status:
                corrected += 1
                emit('attendance.corrected', 'attendance', row.id, user, {'employee_id': staff.employee_id, 'date': d.isoformat(), 'from': row.status, 'to': status})
            row.status, row.check_in, row.check_out, row.hours_worked = status, check_in, check_out, hours
            row.shift_code = shift.code if shift else None
            row.notes = e.notes
            row.updated_by = user['user_id']
            row.updated_at = datetime.utcnow()
        saved += 1
    db.commit()
    emit('attendance.recorded', 'attendance', d.isoformat(), user, {'date': d.isoformat(), 'entries': saved, 'corrections': corrected})
    return {'saved': saved, 'corrected': corrected, 'auto_late': auto_late, 'forced_leave': forced_leave}


@router.get('/attendance/summary')
def attendance_summary(date_from: date, date_to: date, department: Optional[str] = None,
                       db: Session = Depends(get_db), user: dict = Depends(require_roles(*HR_VIEW))):
    if date_to < date_from:
        raise HTTPException(status_code=400, detail='The end date cannot be before the start date')
    if (date_to - date_from).days > 92:
        raise HTTPException(status_code=400, detail='Choose a period of 92 days or less')
    query = db.query(Staff).filter(Staff.status != 'terminated')
    if department:
        query = query.filter(Staff.department == department)
    staff = query.order_by(Staff.first_name, Staff.last_name).all()
    marks = {}
    if staff:
        for a in db.query(Attendance).filter(Attendance.staff_id.in_([s.id for s in staff]), Attendance.date >= date_from, Attendance.date <= date_to).all():
            marks.setdefault(str(a.staff_id), []).append(a)
    rows = []
    for s in staff:
        counts = {k: 0 for k in ATTENDANCE_STATUSES}
        hours = 0.0
        for a in marks.get(str(s.id), []):
            counts[a.status] = counts.get(a.status, 0) + 1
            hours += float(a.hours_worked or 0)
        worked = counts['present'] + counts['late'] + counts['half_day'] + counts['absent']
        score = counts['present'] + counts['late'] + 0.5 * counts['half_day']
        rows.append({
            'staff_id': str(s.id), 'name': s.first_name + ' ' + s.last_name, 'employee_id': s.employee_id,
            'department': s.department, **counts, 'hours': round(hours, 1),
            'rate_pct': round(score / worked * 100, 1) if worked else None,
        })
    return rows


# ---------- Duty roster ----------

@router.get('/roster')
def get_roster(week_start: date, department: str, db: Session = Depends(get_db), user: dict = Depends(require_roles(*HR_VIEW))):
    days = [week_start + timedelta(days=i) for i in range(7)]
    staff = [s for s in staff_on_date(db, days[-1], department)]
    ids = [s.id for s in staff]
    shifts = db.query(ShiftTemplate).filter(ShiftTemplate.is_active == True).order_by(ShiftTemplate.start_time).all()
    shift_by_id = {s.id: s for s in db.query(ShiftTemplate).all()}
    entries = {}
    if ids:
        for r in db.query(RosterEntry).filter(RosterEntry.staff_id.in_(ids), RosterEntry.date >= days[0], RosterEntry.date <= days[-1]).all():
            entries[(str(r.staff_id), r.date)] = r
    leave = approved_leave_days(db, ids, days[0], days[-1])
    creds = {}
    if ids:
        for c in db.query(StaffCredential).filter(StaffCredential.staff_id.in_(ids)).all():
            creds.setdefault(str(c.staff_id), []).append(c)
    holidays = {h.date: h.name for h in db.query(PublicHoliday).filter(PublicHoliday.date >= days[0], PublicHoliday.date <= days[-1]).all()}

    coverage = {d.isoformat(): {} for d in days}
    rows = []
    today = today_eat()
    for s in staff:
        cells = {}
        for d in days:
            entry = entries.get((str(s.id), d))
            shift = shift_by_id.get(entry.shift_id) if entry else None
            cells[d.isoformat()] = {
                'shift_id': str(entry.shift_id) if entry else None,
                'code': shift.code if shift else None,
                'leave': (str(s.id), d) in leave,
            }
            if shift is not None:
                bucket = coverage[d.isoformat()]
                bucket[shift.code] = bucket.get(shift.code, 0) + 1
        rows.append({
            'staff_id': str(s.id), 'employee_id': s.employee_id, 'name': s.first_name + ' ' + s.last_name,
            'job_title': s.job_title, 'licence_status': licence_status(creds.get(str(s.id), []), s.cadre, today), 'cells': cells,
        })
    return {
        'days': [d.isoformat() for d in days],
        'holidays': {d.isoformat(): n for d, n in holidays.items()},
        'shifts': [shift_to_dict(s) for s in shifts],
        'staff': rows,
        'coverage': coverage,
    }


@router.put('/roster')
def set_roster(payload: RosterSet, db: Session = Depends(get_db), user: dict = Depends(require_roles(*HR_OPS))):
    d = payload.work_date
    if d < today_eat():
        raise HTTPException(status_code=400, detail='Past rosters cannot be changed')
    staff = db.query(Staff).filter(Staff.id == payload.staff_id).first()
    if not staff:
        raise HTTPException(status_code=404, detail='Staff record not found')
    if staff.status != 'active':
        raise HTTPException(status_code=400, detail='Only active staff can be rostered')
    if staff.started_at and d < staff.started_at:
        raise HTTPException(status_code=400, detail='This date is before the staff start date')

    existing = db.query(RosterEntry).filter(RosterEntry.staff_id == staff.id, RosterEntry.date == d).first()
    if payload.shift_id is None:
        if existing is not None:
            db.delete(existing)
            db.commit()
        return {'ok': True, 'warnings': []}

    shift = db.query(ShiftTemplate).filter(ShiftTemplate.id == payload.shift_id, ShiftTemplate.is_active == True).first()
    if not shift:
        raise HTTPException(status_code=404, detail='Shift not found')
    if (str(staff.id), d) in approved_leave_days(db, [staff.id], d, d):
        raise HTTPException(status_code=400, detail='This employee is on approved leave on this date')

    warnings = []
    if staff.cadre in CLINICAL_CADRES:
        creds = db.query(StaffCredential).filter(StaffCredential.staff_id == staff.id).all()
        status = licence_status(creds, staff.cadre, today_eat())
        if status == 'expired':
            raise HTTPException(status_code=400, detail='The practising licence has expired. Clinical staff cannot be rostered until it is renewed.')
        if status == 'missing':
            warnings.append('No practising licence on file for this clinical staff member.')
        elif status == 'expiring':
            warnings.append('The practising licence expires soon.')

    shift_by_id = {s.id: s for s in db.query(ShiftTemplate).all()}
    start, end = shift_bounds(d, shift)
    for offset in (-1, 1):
        neighbour = db.query(RosterEntry).filter(RosterEntry.staff_id == staff.id, RosterEntry.date == d + timedelta(days=offset)).first()
        other = shift_by_id.get(neighbour.shift_id) if neighbour else None
        if other is None:
            continue
        o_start, o_end = shift_bounds(neighbour.date, other)
        gap = (start - o_end).total_seconds() / 3600.0 if offset == -1 else (o_start - end).total_seconds() / 3600.0
        if gap < REST_HOURS_MIN:
            warnings.append('Only ' + str(round(max(gap, 0), 1)) + ' hours rest ' + ('after the previous' if offset == -1 else 'before the next') + ' shift (' + str(REST_HOURS_MIN) + ' recommended).')

    week_start = d - timedelta(days=d.weekday())
    week_entries = db.query(RosterEntry).filter(
        RosterEntry.staff_id == staff.id, RosterEntry.date >= week_start, RosterEntry.date <= week_start + timedelta(days=6), RosterEntry.date != d,
    ).all()
    hours = 0.0 if shift.is_oncall else shift_hours(shift)
    for e in week_entries:
        other = shift_by_id.get(e.shift_id)
        if other is not None and not other.is_oncall:
            hours += shift_hours(other)
    if hours > WEEKLY_HOURS_MAX:
        warnings.append('This week totals ' + str(round(hours, 1)) + ' scheduled hours, above the ' + str(WEEKLY_HOURS_MAX) + '-hour weekly limit. Overtime rules apply.')
    if db.query(PublicHoliday).filter(PublicHoliday.date == d).first():
        warnings.append('This date is a public holiday. Holiday work is paid at the higher overtime rate.')

    if existing is None:
        db.add(RosterEntry(staff_id=staff.id, date=d, shift_id=shift.id, department=staff.department, created_by=user['user_id']))
    else:
        existing.shift_id = shift.id
    db.commit()
    emit('roster.assigned', 'roster_entry', staff.id, user, {'employee_id': staff.employee_id, 'date': d.isoformat(), 'shift': shift.code})
    return {'ok': True, 'warnings': warnings}
