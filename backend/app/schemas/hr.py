from pydantic import BaseModel, Field
from datetime import date, time
from uuid import UUID
from typing import Optional, List


class StaffCreate(BaseModel):
    first_name: str = Field(min_length=1)
    last_name: str = Field(min_length=1)
    gender: str
    date_of_birth: date
    phone: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None
    national_id: Optional[str] = None
    tin: Optional[str] = None
    nssf_number: Optional[str] = None
    job_title: str = Field(min_length=2)
    cadre: str
    department: str
    employment_type: str = 'permanent'
    started_at: date
    probation_end_date: Optional[date] = None
    contract_end_date: Optional[date] = None
    bank_name: Optional[str] = None
    bank_account: Optional[str] = None
    basic_salary: Optional[float] = Field(default=None, ge=0)
    emergency_contact_name: Optional[str] = None
    emergency_contact_phone: Optional[str] = None


class StaffUpdate(BaseModel):
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    gender: Optional[str] = None
    date_of_birth: Optional[date] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None
    national_id: Optional[str] = None
    tin: Optional[str] = None
    nssf_number: Optional[str] = None
    job_title: Optional[str] = None
    cadre: Optional[str] = None
    department: Optional[str] = None
    employment_type: Optional[str] = None
    status: Optional[str] = None
    probation_end_date: Optional[date] = None
    contract_end_date: Optional[date] = None
    bank_name: Optional[str] = None
    bank_account: Optional[str] = None
    basic_salary: Optional[float] = Field(default=None, ge=0)
    emergency_contact_name: Optional[str] = None
    emergency_contact_phone: Optional[str] = None
    change_reason: Optional[str] = None


class TerminateRequest(BaseModel):
    ended_at: date
    reason: str = Field(min_length=3)


class CredentialCreate(BaseModel):
    credential_type: str
    title: str = Field(min_length=2)
    issuing_body: Optional[str] = None
    number: Optional[str] = None
    issued_on: Optional[date] = None
    expires_on: Optional[date] = None
    cpd_points: Optional[int] = Field(default=None, ge=0)
    notes: Optional[str] = None


class CredentialUpdate(BaseModel):
    title: Optional[str] = None
    issuing_body: Optional[str] = None
    number: Optional[str] = None
    issued_on: Optional[date] = None
    expires_on: Optional[date] = None
    cpd_points: Optional[int] = Field(default=None, ge=0)
    notes: Optional[str] = None


class LinkUserRequest(BaseModel):
    user_id: UUID


class LeaveTypeUpdate(BaseModel):
    name: Optional[str] = None
    entitlement_days: Optional[int] = Field(default=None, ge=0)
    extended_entitlement_days: Optional[int] = Field(default=None, ge=0)
    cycle_months: Optional[int] = Field(default=None, ge=1, le=120)
    day_count_mode: Optional[str] = None
    full_pay_days: Optional[int] = Field(default=None, ge=0)
    certificate_after_days: Optional[int] = Field(default=None, ge=0)
    min_service_months: Optional[int] = Field(default=None, ge=0)
    is_active: Optional[bool] = None


class LeaveRequestCreate(BaseModel):
    staff_id: Optional[UUID] = None
    leave_type_id: UUID
    start_date: date
    end_date: date
    reason: Optional[str] = None
    medical_certificate_ref: Optional[str] = None
    multiple_birth: bool = False


class DecisionRequest(BaseModel):
    note: Optional[str] = None


class LeaveAdjustmentCreate(BaseModel):
    staff_id: UUID
    leave_type_id: UUID
    days: int
    reason: str = Field(min_length=5)


class HolidayCreate(BaseModel):
    date: date
    name: str = Field(min_length=2)


class ShiftCreate(BaseModel):
    code: str = Field(min_length=1, max_length=6)
    name: str = Field(min_length=2)
    start_time: time
    end_time: time
    is_night: bool = False
    is_oncall: bool = False


class ShiftUpdate(BaseModel):
    is_active: bool


class AttendanceEntry(BaseModel):
    staff_id: UUID
    status: str
    check_in: Optional[time] = None
    check_out: Optional[time] = None
    notes: Optional[str] = None


class AttendanceSave(BaseModel):
    work_date: date
    entries: List[AttendanceEntry]


class RosterSet(BaseModel):
    staff_id: UUID
    work_date: date
    shift_id: Optional[UUID] = None
