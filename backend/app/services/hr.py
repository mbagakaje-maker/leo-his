import calendar
from datetime import datetime, date, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import func

from app.core.events import event_bus
from app.models.hr import Staff, StaffHistory, LeaveType, LeaveRequest, LeaveAdjustment, PublicHoliday

TZ = ZoneInfo('Africa/Dar_es_Salaam')

HR_OPS = ('hr',)
HR_VIEW = ('hr', 'management')
LEAVE_APPROVERS = ('hr', 'management')
ALL_ROLES = ('sys_admin', 'sys_support', 'doctor', 'clinical_officer', 'nurse', 'labtech', 'radiologist',
             'pharmacist', 'physiotherapist', 'management', 'accounts', 'reception', 'hr', 'supplychain')

DEPARTMENTS = ['Reception', 'OPD', 'IPD', 'Maternity', 'ICU', 'Theatre', 'Laboratory', 'Radiology', 'Pharmacy',
               'Accounts', 'Supply Chain', 'HR', 'IT', 'Management', 'Administration']

CADRES = {
    'medical_doctor': 'Medical doctor / specialist',
    'dental': 'Dental practitioner',
    'clinical_officer': 'Clinical officer',
    'nursing_midwifery': 'Nurse / midwife',
    'pharmacy': 'Pharmacist / pharmaceutical technician',
    'laboratory': 'Laboratory scientist / technologist',
    'radiography': 'Radiographer / radiologist',
    'allied_health': 'Physiotherapist / allied health',
    'administration': 'Administration / records',
    'finance': 'Finance / accounts',
    'human_resources': 'Human resources',
    'ict': 'ICT',
    'supply_chain': 'Procurement / stores',
    'support_services': 'Support services',
    'management': 'Management',
}
CLINICAL_CADRES = ('medical_doctor', 'dental', 'clinical_officer', 'nursing_midwifery', 'pharmacy',
                   'laboratory', 'radiography', 'allied_health')

EMPLOYMENT_TYPES = ['permanent', 'contract', 'temporary', 'intern', 'volunteer']
FIXED_TERM_TYPES = ('contract', 'temporary', 'intern')
STAFF_STATUSES = ['active', 'suspended', 'terminated']
ATTENDANCE_STATUSES = ['present', 'late', 'absent', 'half_day', 'leave']

CREDENTIAL_TYPES = {
    'professional_licence': 'Practising licence',
    'registration': 'Professional registration',
    'qualification': 'Academic qualification',
    'certificate': 'Certificate / training',
    'cpd': 'CPD record',
    'other': 'Other',
}
ISSUING_BODIES = [
    'Medical Council of Tanganyika (MCT)',
    'Tanzania Nursing and Midwifery Council (TNMC)',
    'Pharmacy Council (PC)',
    'Health Laboratory Practitioners Council (HLPC)',
    'Other',
]

TRACKED_FIELDS = ('job_title', 'cadre', 'department', 'employment_type', 'status', 'contract_end_date', 'basic_salary')
EXPIRY_WARNING_DAYS = 90
REST_HOURS_MIN = 11
WEEKLY_HOURS_MAX = 45
LATE_GRACE_MINUTES = 15


def emit(event_type, resource_type, resource_id, user, payload):
    event_bus.publish(
        event_type=event_type,
        resource_type=resource_type,
        resource_id=str(resource_id),
        actor_id=user['user_id'],
        actor_role=user['role'],
        payload=payload,
    )


def today_eat():
    return datetime.now(TZ).date()


def iso(value):
    return value.isoformat() if value is not None else None


def add_months(d, months):
    index = d.month - 1 + months
    year = d.year + index // 12
    month = index % 12 + 1
    day = min(d.day, calendar.monthrange(year, month)[1])
    return date(year, month, day)


def months_between(d1, d2):
    months = (d2.year - d1.year) * 12 + (d2.month - d1.month)
    if d2.day < d1.day:
        months -= 1
    return months


def cycle_bounds(started_at, cycle_months, on_date):
    cycle_months = int(cycle_months or 12)
    elapsed = max(0, months_between(started_at, on_date))
    index = elapsed // cycle_months
    start = add_months(started_at, index * cycle_months)
    end = add_months(start, cycle_months) - timedelta(days=1)
    return start, end


def holiday_dates(db, start, end):
    rows = db.query(PublicHoliday.date).filter(PublicHoliday.date >= start, PublicHoliday.date <= end).all()
    return {r[0] for r in rows}


def count_leave_days(start, end, mode, holidays):
    if end < start:
        return 0
    if mode != 'working':
        return (end - start).days + 1
    total = 0
    d = start
    while d <= end:
        if d.weekday() < 5 and d not in holidays:
            total += 1
        d += timedelta(days=1)
    return total


def next_employee_id(db):
    prefix = 'UST-'
    last = db.query(Staff.employee_id).filter(Staff.employee_id.like(prefix + '%')).order_by(Staff.employee_id.desc()).first()
    sequence = 1
    if last and last[0]:
        try:
            sequence = int(str(last[0]).split('-')[-1]) + 1
        except ValueError:
            sequence = 1
    return prefix + str(sequence).zfill(4)


def credential_state(expires_on, today):
    if expires_on is None:
        return 'no_expiry'
    if expires_on < today:
        return 'expired'
    if (expires_on - today).days <= EXPIRY_WARNING_DAYS:
        return 'expiring'
    return 'valid'


def licence_status(credentials, cadre, today):
    licences = [c for c in credentials if c.credential_type == 'professional_licence']
    if not licences:
        return 'missing' if cadre in CLINICAL_CADRES else 'n/a'
    states = [credential_state(c.expires_on, today) for c in licences]
    if any(s in ('valid', 'no_expiry') for s in states):
        return 'valid'
    if 'expiring' in states:
        return 'expiring'
    return 'expired'


def staff_to_dict(s, role, licence=None, linked_email=None):
    full = role == 'hr'
    return {
        'id': str(s.id),
        'employee_id': s.employee_id,
        'first_name': s.first_name,
        'last_name': s.last_name,
        'full_name': s.first_name + ' ' + s.last_name,
        'gender': s.gender,
        'date_of_birth': iso(s.date_of_birth),
        'phone': s.phone,
        'email': s.email,
        'address': s.address,
        'job_title': s.job_title,
        'cadre': s.cadre,
        'department': s.department,
        'employment_type': s.employment_type,
        'status': s.status,
        'started_at': iso(s.started_at),
        'probation_end_date': iso(s.probation_end_date),
        'contract_end_date': iso(s.contract_end_date),
        'ended_at': iso(s.ended_at),
        'termination_reason': s.termination_reason,
        'emergency_contact_name': s.emergency_contact_name,
        'emergency_contact_phone': s.emergency_contact_phone,
        'user_id': str(s.user_id) if s.user_id else None,
        'linked_email': linked_email,
        'licence_status': licence,
        'sensitive_visible': full,
        'national_id': s.national_id if full else None,
        'tin': s.tin if full else None,
        'nssf_number': s.nssf_number if full else None,
        'bank_name': s.bank_name if full else None,
        'bank_account': s.bank_account if full else None,
        'basic_salary': float(s.basic_salary) if (full and s.basic_salary is not None) else None,
    }


def credential_to_dict(c, today):
    return {
        'id': str(c.id),
        'staff_id': str(c.staff_id),
        'credential_type': c.credential_type,
        'title': c.title,
        'issuing_body': c.issuing_body,
        'number': c.number,
        'issued_on': iso(c.issued_on),
        'expires_on': iso(c.expires_on),
        'state': credential_state(c.expires_on, today),
        'cpd_points': c.cpd_points,
        'verified': bool(c.verified),
        'verified_at': iso(c.verified_at),
        'notes': c.notes,
    }


def record_history(db, staff, field, old, new, user_id, reason=None):
    db.add(StaffHistory(
        staff_id=staff.id,
        field=field,
        old_value=None if old is None else str(old),
        new_value=None if new is None else str(new),
        reason=reason,
        changed_by=user_id,
    ))


def find_staff_for_user(db, user):
    return db.query(Staff).filter(Staff.user_id == user['user_id']).first()


def leave_balance(db, staff, ltype, on_date, exclude_request_id=None):
    start, end = cycle_bounds(staff.started_at, ltype.cycle_months, on_date)

    def total(status):
        query = db.query(func.coalesce(func.sum(LeaveRequest.days), 0)).filter(
            LeaveRequest.staff_id == staff.id,
            LeaveRequest.leave_type_id == ltype.id,
            LeaveRequest.status == status,
            LeaveRequest.start_date >= start,
            LeaveRequest.start_date <= end,
        )
        if exclude_request_id is not None:
            query = query.filter(LeaveRequest.id != exclude_request_id)
        return int(query.scalar() or 0)

    used = total('approved')
    pending = total('pending')
    adjustments = int(db.query(func.coalesce(func.sum(LeaveAdjustment.days), 0)).filter(
        LeaveAdjustment.staff_id == staff.id,
        LeaveAdjustment.leave_type_id == ltype.id,
        LeaveAdjustment.cycle_start == start,
    ).scalar() or 0)

    unlimited = ltype.entitlement_days is None
    entitlement = None if unlimited else int(ltype.entitlement_days)
    return {
        'leave_type_id': str(ltype.id),
        'code': ltype.code,
        'name': ltype.name,
        'unlimited': unlimited,
        'entitlement': entitlement,
        'adjustments': adjustments,
        'used': used,
        'pending': pending,
        'available': None if unlimited else entitlement + adjustments - used - pending,
        'remaining': None if unlimited else entitlement + adjustments - used,
        'cycle_start': start.isoformat(),
        'cycle_end': end.isoformat(),
        'paid': bool(ltype.paid),
        'full_pay_days': ltype.full_pay_days,
        'certificate_after_days': ltype.certificate_after_days,
        'extended_entitlement_days': ltype.extended_entitlement_days,
    }


def effective_available(balance, ltype, multiple_birth):
    if balance['unlimited']:
        return None
    extra = 0
    if multiple_birth and ltype.extended_entitlement_days and ltype.entitlement_days is not None:
        extra = int(ltype.extended_entitlement_days) - int(ltype.entitlement_days)
    return balance['available'] + max(0, extra)


def pay_split(ltype, days, used_before):
    if not ltype.paid:
        return 0, 0, days
    if ltype.full_pay_days:
        remaining_full = max(0, int(ltype.full_pay_days) - int(used_before))
        full = min(days, remaining_full)
        return full, days - full, 0
    return days, 0, 0


def approved_leave_days(db, staff_ids, start, end):
    result = {}
    if not staff_ids:
        return result
    rows = db.query(LeaveRequest).filter(
        LeaveRequest.staff_id.in_(staff_ids),
        LeaveRequest.status == 'approved',
        LeaveRequest.start_date <= end,
        LeaveRequest.end_date >= start,
    ).all()
    for r in rows:
        d = max(r.start_date, start)
        last = min(r.end_date, end)
        while d <= last:
            result[(str(r.staff_id), d)] = r.leave_type_code
            d += timedelta(days=1)
    return result


def shift_bounds(day, shift):
    start = datetime.combine(day, shift.start_time)
    end = datetime.combine(day, shift.end_time)
    if end <= start:
        end += timedelta(days=1)
    return start, end


def shift_hours(shift):
    start, end = shift_bounds(date(2000, 1, 1), shift)
    return (end - start).total_seconds() / 3600.0


def leave_to_dict(r, staff_name=None, type_name=None):
    return {
        'id': str(r.id),
        'staff_id': str(r.staff_id),
        'staff_name': staff_name,
        'leave_type_id': str(r.leave_type_id),
        'leave_type_code': r.leave_type_code,
        'leave_type_name': type_name,
        'start_date': iso(r.start_date),
        'end_date': iso(r.end_date),
        'days': r.days,
        'full_pay_days': r.full_pay_days,
        'half_pay_days': r.half_pay_days,
        'unpaid_days': r.unpaid_days,
        'reason': r.reason,
        'medical_certificate_ref': r.medical_certificate_ref,
        'multiple_birth': bool(r.multiple_birth),
        'status': r.status,
        'decision_note': r.decision_note,
        'decided_at': iso(r.decided_at),
        'created_at': iso(r.created_at),
    }
