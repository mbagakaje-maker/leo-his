from collections import Counter
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import or_
from typing import Optional
from datetime import datetime, timedelta

from app.core.database import get_db
from app.core.rbac import require_roles
from app.models.hr import Staff, StaffCredential, StaffHistory, LeaveRequest, LeaveType, RosterEntry, Attendance
from app.models.system_user import SystemUser
from app.schemas.hr import (
    StaffCreate, StaffUpdate, TerminateRequest, CredentialCreate, CredentialUpdate, LinkUserRequest,
)
from app.services.hr import (
    HR_OPS, HR_VIEW, ALL_ROLES, DEPARTMENTS, CADRES, CLINICAL_CADRES, EMPLOYMENT_TYPES, FIXED_TERM_TYPES,
    STAFF_STATUSES, CREDENTIAL_TYPES, ISSUING_BODIES, TRACKED_FIELDS, emit, today_eat, iso, add_months,
    next_employee_id, credential_state, licence_status, staff_to_dict, credential_to_dict, record_history,
    find_staff_for_user, approved_leave_days,
)

router = APIRouter(prefix='/hr', tags=['hr'])


def get_staff_or_404(db, staff_id):
    staff = db.query(Staff).filter(Staff.id == staff_id).first()
    if not staff:
        raise HTTPException(status_code=404, detail='Staff record not found')
    return staff


def credentials_by_staff(db, staff_ids):
    result = {}
    if not staff_ids:
        return result
    for c in db.query(StaffCredential).filter(StaffCredential.staff_id.in_(staff_ids)).all():
        result.setdefault(str(c.staff_id), []).append(c)
    return result


def check_staff_values(data):
    today = today_eat()
    if data.get('gender') and data['gender'] not in ('female', 'male'):
        raise HTTPException(status_code=400, detail='Gender must be female or male')
    if data.get('cadre') and data['cadre'] not in CADRES:
        raise HTTPException(status_code=400, detail='Unknown cadre')
    if data.get('employment_type') and data['employment_type'] not in EMPLOYMENT_TYPES:
        raise HTTPException(status_code=400, detail='Unknown employment type')
    if data.get('department') and data['department'] not in DEPARTMENTS:
        raise HTTPException(status_code=400, detail='Unknown department')
    dob = data.get('date_of_birth')
    if dob and dob > add_months(today, -216):
        raise HTTPException(status_code=400, detail='Staff must be at least 18 years old')
    started = data.get('started_at')
    if started and started > today + timedelta(days=365):
        raise HTTPException(status_code=400, detail='Start date is too far in the future')


def clean_text(data):
    for key, value in list(data.items()):
        if isinstance(value, str):
            value = value.strip()
            data[key] = value if value != '' else None
    return data


@router.get('/meta')
def meta(user: dict = Depends(require_roles(*ALL_ROLES))):
    return {
        'departments': DEPARTMENTS,
        'cadres': [{'key': k, 'label': v, 'clinical': k in CLINICAL_CADRES} for k, v in CADRES.items()],
        'employment_types': EMPLOYMENT_TYPES,
        'statuses': STAFF_STATUSES,
        'credential_types': [{'key': k, 'label': v} for k, v in CREDENTIAL_TYPES.items()],
        'issuing_bodies': ISSUING_BODIES,
    }


@router.get('/me')
def my_record(db: Session = Depends(get_db), user: dict = Depends(require_roles(*ALL_ROLES))):
    staff = find_staff_for_user(db, user)
    if not staff:
        return {'linked': False}
    out = staff_to_dict(staff, 'self')
    out['linked'] = True
    return out


@router.get('/staff')
def list_staff(search: Optional[str] = None, department: Optional[str] = None, status: Optional[str] = None,
               cadre: Optional[str] = None, db: Session = Depends(get_db), user: dict = Depends(require_roles(*HR_VIEW))):
    query = db.query(Staff)
    if search:
        like = '%' + search + '%'
        query = query.filter(or_(Staff.first_name.ilike(like), Staff.last_name.ilike(like),
                                 Staff.employee_id.ilike(like), Staff.job_title.ilike(like)))
    if department:
        query = query.filter(Staff.department == department)
    if status:
        query = query.filter(Staff.status == status)
    if cadre:
        query = query.filter(Staff.cadre == cadre)
    rows = query.order_by(Staff.first_name, Staff.last_name).limit(500).all()

    today = today_eat()
    creds = credentials_by_staff(db, [s.id for s in rows])
    user_ids = [s.user_id for s in rows if s.user_id]
    emails = {}
    if user_ids:
        emails = {str(u.id): u.email for u in db.query(SystemUser).filter(SystemUser.id.in_(user_ids)).all()}
    return [staff_to_dict(s, user['role'], licence_status(creds.get(str(s.id), []), s.cadre, today),
                          emails.get(str(s.user_id))) for s in rows]


@router.post('/staff')
def create_staff(payload: StaffCreate, db: Session = Depends(get_db), user: dict = Depends(require_roles(*HR_OPS))):
    data = clean_text(payload.model_dump())
    check_staff_values(data)
    if data.get('employment_type') in FIXED_TERM_TYPES and not data.get('contract_end_date'):
        raise HTTPException(status_code=400, detail='A contract end date is required for fixed-term staff')
    if data.get('contract_end_date') and data['contract_end_date'] <= data['started_at']:
        raise HTTPException(status_code=400, detail='The contract end date must be after the start date')
    if data.get('national_id') and db.query(Staff).filter(Staff.national_id == data['national_id']).first():
        raise HTTPException(status_code=400, detail='A staff record with this national ID already exists')
    if data.get('probation_end_date') is None and data.get('employment_type') in ('permanent', 'contract'):
        data['probation_end_date'] = add_months(data['started_at'], 6)

    staff = Staff(employee_id=next_employee_id(db), status='active', created_by=user['user_id'], **data)
    db.add(staff)
    db.commit()
    db.refresh(staff)
    emit('staff.onboarded', 'staff', staff.id, user, {'employee_id': staff.employee_id, 'department': staff.department, 'cadre': staff.cadre})
    return staff_to_dict(staff, user['role'], licence_status([], staff.cadre, today_eat()))


@router.get('/staff/{staff_id}')
def get_staff(staff_id: str, db: Session = Depends(get_db), user: dict = Depends(require_roles(*HR_VIEW))):
    staff = get_staff_or_404(db, staff_id)
    today = today_eat()
    creds = db.query(StaffCredential).filter(StaffCredential.staff_id == staff.id).order_by(StaffCredential.expires_on.asc()).all()
    email = None
    if staff.user_id:
        account = db.query(SystemUser).filter(SystemUser.id == staff.user_id).first()
        email = account.email if account else None
    out = staff_to_dict(staff, user['role'], licence_status(creds, staff.cadre, today), email)
    out['credentials'] = [credential_to_dict(c, today) for c in creds]
    return out


@router.patch('/staff/{staff_id}')
def update_staff(staff_id: str, payload: StaffUpdate, db: Session = Depends(get_db), user: dict = Depends(require_roles(*HR_OPS))):
    staff = get_staff_or_404(db, staff_id)
    if staff.status == 'terminated':
        raise HTTPException(status_code=400, detail='Terminated records are read-only')
    data = clean_text(payload.model_dump(exclude_unset=True))
    reason = data.pop('change_reason', None)
    if data.get('status') is not None and data['status'] not in ('active', 'suspended'):
        raise HTTPException(status_code=400, detail='Use the terminate action to end employment')
    check_staff_values(data)
    for required in ('first_name', 'last_name', 'job_title', 'cadre', 'department'):
        if required in data and not data[required]:
            raise HTTPException(status_code=400, detail=required.replace('_', ' ').capitalize() + ' cannot be empty')
    if data.get('national_id'):
        other = db.query(Staff).filter(Staff.national_id == data['national_id'], Staff.id != staff.id).first()
        if other:
            raise HTTPException(status_code=400, detail='Another staff record already uses this national ID')

    old_status = staff.status
    changes = []
    for field in TRACKED_FIELDS:
        if field in data and str(getattr(staff, field)) != str(data[field]):
            record_history(db, staff, field, getattr(staff, field), data[field], user['user_id'], reason)
            changes.append(field)
    for field, value in data.items():
        setattr(staff, field, value)
    staff.updated_at = datetime.utcnow()

    account_note = None
    if 'status' in data and data['status'] != old_status and staff.user_id:
        account = db.query(SystemUser).filter(SystemUser.id == staff.user_id).first()
        if account is not None and hasattr(account, 'is_active'):
            account.is_active = (data['status'] == 'active')
            account_note = 'Linked system account ' + ('re-enabled.' if account.is_active else 'disabled while suspended.')
    db.commit()
    db.refresh(staff)
    emit('staff.updated', 'staff', staff.id, user, {'employee_id': staff.employee_id, 'tracked_changes': changes})
    out = staff_to_dict(staff, user['role'])
    out['account_note'] = account_note
    return out


@router.post('/staff/{staff_id}/terminate')
def terminate_staff(staff_id: str, payload: TerminateRequest, db: Session = Depends(get_db), user: dict = Depends(require_roles(*HR_OPS))):
    staff = get_staff_or_404(db, staff_id)
    if staff.status == 'terminated':
        raise HTTPException(status_code=400, detail='This staff member is already terminated')
    if payload.ended_at < staff.started_at:
        raise HTTPException(status_code=400, detail='The end date cannot be before the start date')

    record_history(db, staff, 'status', staff.status, 'terminated', user['user_id'], payload.reason)
    staff.status = 'terminated'
    staff.ended_at = payload.ended_at
    staff.termination_reason = payload.reason
    staff.updated_at = datetime.utcnow()

    account_disabled = False
    if staff.user_id:
        account = db.query(SystemUser).filter(SystemUser.id == staff.user_id).first()
        if account is not None and hasattr(account, 'is_active'):
            account.is_active = False
            account_disabled = True

    cancelled = 0
    for req in db.query(LeaveRequest).filter(LeaveRequest.staff_id == staff.id, LeaveRequest.status == 'pending').all():
        req.status = 'cancelled'
        req.decision_note = 'Cancelled: employment ended'
        cancelled += 1
    released = db.query(RosterEntry).filter(RosterEntry.staff_id == staff.id, RosterEntry.date >= today_eat()).delete(synchronize_session=False)
    db.commit()
    emit('staff.terminated', 'staff', staff.id, user, {'employee_id': staff.employee_id, 'account_disabled': account_disabled})
    return {'status': 'terminated', 'account_disabled': account_disabled, 'pending_leave_cancelled': cancelled, 'roster_slots_released': released}


@router.get('/staff/{staff_id}/history')
def staff_history(staff_id: str, db: Session = Depends(get_db), user: dict = Depends(require_roles(*HR_OPS))):
    get_staff_or_404(db, staff_id)
    rows = db.query(StaffHistory).filter(StaffHistory.staff_id == staff_id).order_by(StaffHistory.changed_at.desc()).limit(200).all()
    return [{'id': str(r.id), 'field': r.field, 'old_value': r.old_value, 'new_value': r.new_value,
             'reason': r.reason, 'changed_at': iso(r.changed_at)} for r in rows]


# ---------- Credentials ----------

@router.post('/staff/{staff_id}/credentials')
def add_credential(staff_id: str, payload: CredentialCreate, db: Session = Depends(get_db), user: dict = Depends(require_roles(*HR_OPS))):
    staff = get_staff_or_404(db, staff_id)
    if payload.credential_type not in CREDENTIAL_TYPES:
        raise HTTPException(status_code=400, detail='Unknown credential type')
    if payload.credential_type in ('professional_licence', 'registration') and not payload.number:
        raise HTTPException(status_code=400, detail='A licence or registration number is required')
    if payload.issued_on and payload.expires_on and payload.expires_on <= payload.issued_on:
        raise HTTPException(status_code=400, detail='The expiry date must be after the issue date')
    cred = StaffCredential(staff_id=staff.id, created_by=user['user_id'], verified=False, **clean_text(payload.model_dump()))
    db.add(cred)
    db.commit()
    db.refresh(cred)
    emit('credential.added', 'staff_credential', cred.id, user, {'employee_id': staff.employee_id, 'type': cred.credential_type})
    return credential_to_dict(cred, today_eat())


@router.patch('/credentials/{cred_id}')
def update_credential(cred_id: str, payload: CredentialUpdate, db: Session = Depends(get_db), user: dict = Depends(require_roles(*HR_OPS))):
    cred = db.query(StaffCredential).filter(StaffCredential.id == cred_id).first()
    if not cred:
        raise HTTPException(status_code=404, detail='Credential not found')
    data = clean_text(payload.model_dump(exclude_unset=True))
    for key, value in data.items():
        setattr(cred, key, value)
    if 'expires_on' in data or 'number' in data:
        cred.verified = False
        cred.verified_by = None
        cred.verified_at = None
    db.commit()
    db.refresh(cred)
    emit('credential.updated', 'staff_credential', cred.id, user, {'changes': list(data.keys())})
    return credential_to_dict(cred, today_eat())


@router.patch('/credentials/{cred_id}/verify')
def verify_credential(cred_id: str, db: Session = Depends(get_db), user: dict = Depends(require_roles(*HR_OPS))):
    cred = db.query(StaffCredential).filter(StaffCredential.id == cred_id).first()
    if not cred:
        raise HTTPException(status_code=404, detail='Credential not found')
    cred.verified = True
    cred.verified_by = user['user_id']
    cred.verified_at = datetime.utcnow()
    db.commit()
    db.refresh(cred)
    emit('credential.verified', 'staff_credential', cred.id, user, {'type': cred.credential_type, 'number': cred.number})
    return credential_to_dict(cred, today_eat())


@router.delete('/credentials/{cred_id}')
def delete_credential(cred_id: str, db: Session = Depends(get_db), user: dict = Depends(require_roles(*HR_OPS))):
    cred = db.query(StaffCredential).filter(StaffCredential.id == cred_id).first()
    if not cred:
        raise HTTPException(status_code=404, detail='Credential not found')
    emit('credential.deleted', 'staff_credential', cred.id, user, {'type': cred.credential_type, 'title': cred.title})
    db.delete(cred)
    db.commit()
    return {'deleted': True}


# ---------- Account link (joiner step) ----------

@router.get('/unlinked-users')
def unlinked_users(db: Session = Depends(get_db), user: dict = Depends(require_roles(*HR_OPS))):
    linked = [r[0] for r in db.query(Staff.user_id).filter(Staff.user_id.isnot(None)).all()]
    query = db.query(SystemUser)
    if linked:
        query = query.filter(~SystemUser.id.in_(linked))
    return [{'id': str(u.id), 'email': u.email, 'role': u.role,
             'department': getattr(u, 'department', None), 'is_active': getattr(u, 'is_active', True)}
            for u in query.order_by(SystemUser.email).all()]


@router.put('/staff/{staff_id}/link-user')
def link_user(staff_id: str, payload: LinkUserRequest, db: Session = Depends(get_db), user: dict = Depends(require_roles(*HR_OPS))):
    staff = get_staff_or_404(db, staff_id)
    if staff.status == 'terminated':
        raise HTTPException(status_code=400, detail='Terminated staff cannot be linked to an account')
    if staff.user_id:
        raise HTTPException(status_code=400, detail='This staff member is already linked to an account')
    account = db.query(SystemUser).filter(SystemUser.id == payload.user_id).first()
    if not account:
        raise HTTPException(status_code=404, detail='System account not found')
    if db.query(Staff).filter(Staff.user_id == account.id).first():
        raise HTTPException(status_code=400, detail='This account is already linked to another staff member')
    staff.user_id = account.id
    staff.updated_at = datetime.utcnow()
    db.commit()
    emit('staff.account_linked', 'staff', staff.id, user, {'employee_id': staff.employee_id, 'account': account.email})
    return {'linked': True, 'email': account.email}


@router.delete('/staff/{staff_id}/link-user')
def unlink_user(staff_id: str, db: Session = Depends(get_db), user: dict = Depends(require_roles(*HR_OPS))):
    staff = get_staff_or_404(db, staff_id)
    staff.user_id = None
    staff.updated_at = datetime.utcnow()
    db.commit()
    emit('staff.account_unlinked', 'staff', staff.id, user, {'employee_id': staff.employee_id})
    return {'linked': False}


# ---------- Dashboard ----------

@router.get('/analytics/dashboard')
def hr_dashboard(db: Session = Depends(get_db), user: dict = Depends(require_roles(*HR_VIEW))):
    today = today_eat()
    everyone = db.query(Staff).all()
    current = [s for s in everyone if s.status != 'terminated']
    creds = credentials_by_staff(db, [s.id for s in current])

    def counted(values):
        return [{'name': k or 'Not set', 'count': v} for k, v in Counter(values).most_common()]

    expired, expiring, missing = [], [], []
    for s in current:
        if s.cadre not in CLINICAL_CADRES:
            continue
        state = licence_status(creds.get(str(s.id), []), s.cadre, today)
        name = s.first_name + ' ' + s.last_name
        licences = [c for c in creds.get(str(s.id), []) if c.credential_type == 'professional_licence' and c.expires_on]
        latest = max(licences, key=lambda c: c.expires_on) if licences else None
        if state == 'expired' and latest:
            expired.append({'name': name, 'expires_on': iso(latest.expires_on)})
        elif state == 'expiring' and latest:
            expiring.append({'name': name, 'expires_on': iso(latest.expires_on), 'days': (latest.expires_on - today).days})
        elif state == 'missing':
            missing.append(name)

    def upcoming(field, window):
        rows = []
        for s in current:
            d = getattr(s, field)
            if d is not None and today <= d <= today + timedelta(days=window):
                rows.append({'name': s.first_name + ' ' + s.last_name, field: iso(d), 'days': (d - today).days})
        return sorted(rows, key=lambda r: r['days'])

    staff_by_id = {str(s.id): s for s in current}
    leave_today = approved_leave_days(db, [s.id for s in current], today, today)
    on_leave = []
    for (sid, _day), code in leave_today.items():
        s = staff_by_id.get(sid)
        if s is not None:
            on_leave.append({'name': s.first_name + ' ' + s.last_name, 'leave_type': code})

    window_start = today - timedelta(days=6)
    rows = db.query(Attendance).filter(Attendance.date >= window_start, Attendance.date <= today).all()
    counted_days = [r for r in rows if r.status in ('present', 'late', 'half_day', 'absent')]
    score = sum(1.0 if r.status in ('present', 'late') else 0.5 if r.status == 'half_day' else 0.0 for r in counted_days)
    rate = round(score / len(counted_days) * 100, 1) if counted_days else None
    absent_today = len([r for r in rows if r.date == today and r.status == 'absent'])

    year_ago = today - timedelta(days=365)
    terminated_12m = len([s for s in everyone if s.status == 'terminated' and s.ended_at and s.ended_at >= year_ago])
    denominator = len(current) + terminated_12m

    return {
        'headcount': len(current),
        'active': len([s for s in current if s.status == 'active']),
        'suspended': len([s for s in current if s.status == 'suspended']),
        'terminated_12m': terminated_12m,
        'turnover_12m_pct': round(terminated_12m / denominator * 100, 1) if denominator else 0.0,
        'new_hires_90d': len([s for s in current if s.started_at and s.started_at >= today - timedelta(days=90)]),
        'by_department': counted([s.department for s in current]),
        'by_cadre': counted([CADRES.get(s.cadre, s.cadre) for s in current]),
        'by_type': counted([s.employment_type for s in current]),
        'on_leave_today': on_leave,
        'pending_leave': db.query(LeaveRequest).filter(LeaveRequest.status == 'pending').count(),
        'attendance_7d_rate_pct': rate,
        'absent_today': absent_today,
        'licences': {'expired': expired, 'expiring': sorted(expiring, key=lambda r: r['days']), 'missing': missing},
        'contracts_ending': upcoming('contract_end_date', 60),
        'probation_ending': upcoming('probation_end_date', 30),
        'unlinked_accounts': len([s for s in current if s.user_id is None]),
    }
