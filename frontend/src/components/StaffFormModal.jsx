import { useEffect, useState } from 'react';
import { hrApi } from '../lib/hrApi';
import { num, inputClass, primaryBtn, ghostBtn } from '../lib/supplyUtils';
import SupplyModal from './SupplyModal';

const emptyForm = {
  first_name: '', last_name: '', gender: 'female', date_of_birth: '', phone: '', email: '', address: '',
  national_id: '', tin: '', nssf_number: '', job_title: '', cadre: '', department: '', employment_type: 'permanent',
  started_at: '', probation_end_date: '', contract_end_date: '', bank_name: '', bank_account: '', basic_salary: '',
  emergency_contact_name: '', emergency_contact_phone: '', change_reason: '',
};

function Field({ label, children, hint }) {
  return (
    <div>
      <label className='block text-sm font-medium text-slate-700 mb-1'>{label}</label>
      {children}
      {hint && <p className='text-xs text-slate-400 mt-1'>{hint}</p>}
    </div>
  );
}

export default function StaffFormModal({ staff, onClose, onSaved }) {
  const editing = Boolean(staff);
  const [meta, setMeta] = useState(null);
  const [form, setForm] = useState(() => {
    if (!staff) return emptyForm;
    const next = { ...emptyForm };
    Object.keys(emptyForm).forEach((k) => { if (staff[k] !== undefined && staff[k] !== null) next[k] = staff[k]; });
    return next;
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  useEffect(() => {
    hrApi.meta().then(setMeta).catch((e) => setError(e.message));
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    const text = (v) => (v === '' || v === undefined ? null : v);
    const payload = {
      first_name: form.first_name, last_name: form.last_name, gender: form.gender,
      date_of_birth: text(form.date_of_birth), phone: text(form.phone), email: text(form.email), address: text(form.address),
      job_title: form.job_title, cadre: form.cadre, department: form.department, employment_type: form.employment_type,
      probation_end_date: text(form.probation_end_date), contract_end_date: text(form.contract_end_date),
      emergency_contact_name: text(form.emergency_contact_name), emergency_contact_phone: text(form.emergency_contact_phone),
    };
    if (!editing || staff.sensitive_visible) {
      payload.national_id = text(form.national_id);
      payload.tin = text(form.tin);
      payload.nssf_number = text(form.nssf_number);
      payload.bank_name = text(form.bank_name);
      payload.bank_account = text(form.bank_account);
      payload.basic_salary = num(form.basic_salary);
    }
    try {
      if (editing) {
        payload.change_reason = text(form.change_reason);
        await hrApi.updateStaff(staff.id, payload);
        onSaved('Staff record updated.');
      } else {
        payload.started_at = form.started_at;
        await hrApi.createStaff(payload);
        onSaved('Staff member registered. Link a system account from their profile.');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const fixedTerm = ['contract', 'temporary', 'intern'].includes(form.employment_type);

  return (
    <SupplyModal title={editing ? 'Edit staff record' : 'Register staff member'} subtitle={editing ? staff.employee_id : 'An employee ID is generated automatically.'} onClose={onClose} width='max-w-3xl'>
      <form onSubmit={submit} className='space-y-5'>
        <p className='text-xs font-semibold text-slate-500 uppercase tracking-wide'>Personal details</p>
        <div className='grid grid-cols-3 gap-4'>
          <Field label='First name'><input required value={form.first_name} onChange={set('first_name')} className={inputClass} /></Field>
          <Field label='Last name'><input required value={form.last_name} onChange={set('last_name')} className={inputClass} /></Field>
          <Field label='Gender'>
            <select value={form.gender} onChange={set('gender')} className={inputClass}>
              <option value='female'>Female</option>
              <option value='male'>Male</option>
            </select>
          </Field>
          <Field label='Date of birth'><input type='date' required value={form.date_of_birth} onChange={set('date_of_birth')} className={inputClass} /></Field>
          <Field label='Phone'><input value={form.phone} onChange={set('phone')} className={inputClass} /></Field>
          <Field label='Email'><input type='email' value={form.email} onChange={set('email')} className={inputClass} /></Field>
        </div>
        <Field label='Address'><input value={form.address} onChange={set('address')} className={inputClass} /></Field>
        <div className='grid grid-cols-2 gap-4'>
          <Field label='Emergency contact name'><input value={form.emergency_contact_name} onChange={set('emergency_contact_name')} className={inputClass} /></Field>
          <Field label='Emergency contact phone'><input value={form.emergency_contact_phone} onChange={set('emergency_contact_phone')} className={inputClass} /></Field>
        </div>

        <p className='text-xs font-semibold text-slate-500 uppercase tracking-wide pt-2'>Employment</p>
        <div className='grid grid-cols-3 gap-4'>
          <Field label='Job title'><input required value={form.job_title} onChange={set('job_title')} placeholder='e.g. Registered nurse' className={inputClass} /></Field>
          <Field label='Cadre'>
            <select required value={form.cadre} onChange={set('cadre')} className={inputClass}>
              <option value=''>Select cadre</option>
              {meta && meta.cadres.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
            </select>
          </Field>
          <Field label='Department'>
            <select required value={form.department} onChange={set('department')} className={inputClass}>
              <option value=''>Select department</option>
              {meta && meta.departments.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </Field>
          <Field label='Employment type'>
            <select value={form.employment_type} onChange={set('employment_type')} className={inputClass}>
              {meta && meta.employment_types.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </Field>
          {!editing && <Field label='Start date'><input type='date' required value={form.started_at} onChange={set('started_at')} className={inputClass} /></Field>}
          <Field label='Probation ends' hint='Defaults to 6 months for permanent and contract staff.'>
            <input type='date' value={form.probation_end_date} onChange={set('probation_end_date')} className={inputClass} />
          </Field>
          {(fixedTerm || form.contract_end_date) && (
            <Field label={'Contract end date' + (fixedTerm ? ' (required)' : '')}>
              <input type='date' required={fixedTerm} value={form.contract_end_date} onChange={set('contract_end_date')} className={inputClass} />
            </Field>
          )}
        </div>

        {(!editing || staff.sensitive_visible) && (
          <>
            <p className='text-xs font-semibold text-slate-500 uppercase tracking-wide pt-2'>Statutory and payroll details (visible to HR only)</p>
            <div className='grid grid-cols-3 gap-4'>
              <Field label='National ID (NIDA)'><input value={form.national_id} onChange={set('national_id')} className={inputClass} /></Field>
              <Field label='TIN'><input value={form.tin} onChange={set('tin')} className={inputClass} /></Field>
              <Field label='NSSF number'><input value={form.nssf_number} onChange={set('nssf_number')} className={inputClass} /></Field>
              <Field label='Bank'><input value={form.bank_name} onChange={set('bank_name')} className={inputClass} /></Field>
              <Field label='Bank account'><input value={form.bank_account} onChange={set('bank_account')} className={inputClass} /></Field>
              <Field label='Basic salary (TZS / month)'><input type='number' min='0' value={form.basic_salary} onChange={set('basic_salary')} className={inputClass} /></Field>
            </div>
          </>
        )}

        {editing && (
          <Field label='Reason for change' hint='Recorded in the employment history when job, department, contract or salary changes.'>
            <input value={form.change_reason} onChange={set('change_reason')} className={inputClass} />
          </Field>
        )}

        {error && <p className='text-sm text-[var(--color-status-critical)]'>{error}</p>}
        <div className='flex gap-3 pt-2'>
          <button type='button' onClick={onClose} className={ghostBtn + ' flex-1'}>Cancel</button>
          <button type='submit' disabled={saving || !meta} className={primaryBtn + ' flex-1'}>{saving ? 'Saving...' : editing ? 'Save changes' : 'Register staff'}</button>
        </div>
      </form>
    </SupplyModal>
  );
}
