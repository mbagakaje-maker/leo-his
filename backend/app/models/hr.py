from sqlalchemy import Column, Text, Numeric, Integer, Boolean, Date, Time, DateTime, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID
import uuid
from datetime import datetime
from app.core.database import Base


class Staff(Base):
    __tablename__ = "staff"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    employee_id = Column(Text, unique=True, nullable=False)
    first_name = Column(Text, nullable=False)
    last_name = Column(Text, nullable=False)
    gender = Column(Text, nullable=True)
    date_of_birth = Column(Date, nullable=True)
    phone = Column(Text, nullable=True)
    email = Column(Text, nullable=True)
    address = Column(Text, nullable=True)
    national_id = Column(Text, unique=True, nullable=True)
    tin = Column(Text, nullable=True)
    nssf_number = Column(Text, nullable=True)
    job_title = Column(Text, nullable=True)
    cadre = Column(Text, nullable=True)
    department = Column(Text, nullable=True)
    employment_type = Column(Text, default="permanent")
    status = Column(Text, default="active")
    started_at = Column(Date, nullable=True)
    probation_end_date = Column(Date, nullable=True)
    contract_end_date = Column(Date, nullable=True)
    ended_at = Column(Date, nullable=True)
    termination_reason = Column(Text, nullable=True)
    bank_name = Column(Text, nullable=True)
    bank_account = Column(Text, nullable=True)
    basic_salary = Column(Numeric, nullable=True)
    emergency_contact_name = Column(Text, nullable=True)
    emergency_contact_phone = Column(Text, nullable=True)
    user_id = Column(UUID(as_uuid=True), unique=True, nullable=True)
    created_by = Column(UUID(as_uuid=True), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow)


class StaffCredential(Base):
    __tablename__ = "staff_credential"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    staff_id = Column(UUID(as_uuid=True), index=True, nullable=False)
    credential_type = Column(Text, nullable=False)
    title = Column(Text, nullable=False)
    issuing_body = Column(Text, nullable=True)
    number = Column(Text, nullable=True)
    issued_on = Column(Date, nullable=True)
    expires_on = Column(Date, nullable=True)
    cpd_points = Column(Integer, nullable=True)
    verified = Column(Boolean, default=False)
    verified_by = Column(UUID(as_uuid=True), nullable=True)
    verified_at = Column(DateTime, nullable=True)
    notes = Column(Text, nullable=True)
    created_by = Column(UUID(as_uuid=True), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class StaffHistory(Base):
    __tablename__ = "staff_history"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    staff_id = Column(UUID(as_uuid=True), index=True, nullable=False)
    field = Column(Text, nullable=False)
    old_value = Column(Text, nullable=True)
    new_value = Column(Text, nullable=True)
    reason = Column(Text, nullable=True)
    changed_by = Column(UUID(as_uuid=True), nullable=True)
    changed_at = Column(DateTime, default=datetime.utcnow)


class LeaveType(Base):
    __tablename__ = "leave_type"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    code = Column(Text, unique=True, nullable=False)
    name = Column(Text, nullable=False)
    entitlement_days = Column(Integer, nullable=True)
    extended_entitlement_days = Column(Integer, nullable=True)
    cycle_months = Column(Integer, default=12)
    day_count_mode = Column(Text, default="calendar")
    paid = Column(Boolean, default=True)
    full_pay_days = Column(Integer, nullable=True)
    gender = Column(Text, default="any")
    certificate_after_days = Column(Integer, nullable=True)
    min_service_months = Column(Integer, default=0)
    is_statutory = Column(Boolean, default=False)
    is_active = Column(Boolean, default=True)
    description = Column(Text, nullable=True)


class LeaveRequest(Base):
    __tablename__ = "leave_request"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    staff_id = Column(UUID(as_uuid=True), index=True, nullable=False)
    leave_type_id = Column(UUID(as_uuid=True), nullable=False)
    leave_type_code = Column(Text, nullable=True)
    start_date = Column(Date, nullable=False)
    end_date = Column(Date, nullable=False)
    days = Column(Integer, nullable=False)
    full_pay_days = Column(Integer, default=0)
    half_pay_days = Column(Integer, default=0)
    unpaid_days = Column(Integer, default=0)
    reason = Column(Text, nullable=True)
    medical_certificate_ref = Column(Text, nullable=True)
    multiple_birth = Column(Boolean, default=False)
    status = Column(Text, default="pending")
    requested_by = Column(UUID(as_uuid=True), nullable=True)
    approved_by = Column(UUID(as_uuid=True), nullable=True)
    decided_at = Column(DateTime, nullable=True)
    decision_note = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class LeaveAdjustment(Base):
    __tablename__ = "leave_adjustment"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    staff_id = Column(UUID(as_uuid=True), index=True, nullable=False)
    leave_type_id = Column(UUID(as_uuid=True), nullable=False)
    cycle_start = Column(Date, nullable=False)
    days = Column(Integer, nullable=False)
    reason = Column(Text, nullable=False)
    created_by = Column(UUID(as_uuid=True), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class PublicHoliday(Base):
    __tablename__ = "public_holiday"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    date = Column(Date, unique=True, nullable=False)
    name = Column(Text, nullable=False)
    source = Column(Text, default="manual")


class ShiftTemplate(Base):
    __tablename__ = "shift_template"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    code = Column(Text, unique=True, nullable=False)
    name = Column(Text, nullable=False)
    start_time = Column(Time, nullable=False)
    end_time = Column(Time, nullable=False)
    is_night = Column(Boolean, default=False)
    is_oncall = Column(Boolean, default=False)
    is_active = Column(Boolean, default=True)


class RosterEntry(Base):
    __tablename__ = "roster_entry"
    __table_args__ = (UniqueConstraint("staff_id", "date", name="uq_roster_staff_date"),)

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    staff_id = Column(UUID(as_uuid=True), index=True, nullable=False)
    date = Column(Date, index=True, nullable=False)
    shift_id = Column(UUID(as_uuid=True), nullable=False)
    department = Column(Text, nullable=True)
    created_by = Column(UUID(as_uuid=True), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class Attendance(Base):
    __tablename__ = "attendance"
    __table_args__ = (UniqueConstraint("staff_id", "date", name="uq_attendance_staff_date"),)

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    staff_id = Column(UUID(as_uuid=True), index=True, nullable=False)
    date = Column(Date, index=True, nullable=False)
    status = Column(Text, nullable=False)
    check_in = Column(Time, nullable=True)
    check_out = Column(Time, nullable=True)
    hours_worked = Column(Numeric, nullable=True)
    shift_code = Column(Text, nullable=True)
    notes = Column(Text, nullable=True)
    recorded_by = Column(UUID(as_uuid=True), nullable=True)
    recorded_at = Column(DateTime, default=datetime.utcnow)
    updated_by = Column(UUID(as_uuid=True), nullable=True)
    updated_at = Column(DateTime, nullable=True)
