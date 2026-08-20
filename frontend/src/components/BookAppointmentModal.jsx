import { useState, useEffect } from 'react';
import { api } from '../lib/api';

const DEPARTMENTS = ['Outpatient', 'Inpatient', 'Laboratory', 'Radiology', 'Pharmacy', 'Accounts'];
const TYPES = ['consultation', 'followup', 'procedure'];

export default function BookAppointmentModal({ patient, onClose, onBooked }) {
  const [department, setDepartment] = useState(DEPARTMENTS[0]);
  const [practitionerId, setPractitionerId] = useState('');
  const [reason, setReason] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [type, setType] = useState(TYPES[0]);
  const [doctors, setDoctors] = useState([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!patient) return;
    api.listUsers().then((users) => {
      setDoctors(users.filter((u) => u.role === 'doctor' || u.role === 'clinical_officer'));
    }).catch(() => {});
  }, [patient]);

  if (!patient) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await api.createAppointment({
        patient_id: patient.id,
        practitioner_id: practitionerId || null,
        department,
        reason,
        appointment_date: date,
        appointment_time: time,
        type,
      });
      onBooked();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className='fixed inset-0 z-50 flex items-center justify-center'>
      <div className='absolute inset-0 bg-black/30' onClick={onClose} />
      <div className='relative w-full max-w-sm bg-white rounded-lg shadow-xl'>
        <div className='px-6 py-4 border-b border-[var(--color-border)]'>
          <h2 className='text-lg font-semibold text-[var(--color-ink)]'>Book Appointment</h2>
          <p className='text-sm text-slate-500 mt-0.5'>{patient.first_name} {patient.last_name}</p>
        </div>

        <form onSubmit={handleSubmit} className='p-6 space-y-4'>
          <div>
            <label className='block text-sm font-medium text-slate-700 mb-1'>Department</label>
            <select value={department} onChange={(e) => setDepartment(e.target.value)}
              className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]'>
              {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>

          <div>
            <label className='block text-sm font-medium text-slate-700 mb-1'>Provider</label>
            <select value={practitionerId} onChange={(e) => setPractitionerId(e.target.value)}
              className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]'>
              <option value=''>Any available provider</option>
              {doctors.map((d) => <option key={d.id} value={d.id}>{d.email} ({d.role})</option>)}
            </select>
          </div>

          <div>
            <label className='block text-sm font-medium text-slate-700 mb-1'>Reason for visit</label>
            <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder='e.g. Follow-up on blood pressure'
              className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]' />
          </div>

          <div className='grid grid-cols-2 gap-4'>
            <div>
              <label className='block text-sm font-medium text-slate-700 mb-1'>Date</label>
              <input type='date' required value={date} onChange={(e) => setDate(e.target.value)}
                className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]' />
            </div>
            <div>
              <label className='block text-sm font-medium text-slate-700 mb-1'>Time</label>
              <input type='time' required value={time} onChange={(e) => setTime(e.target.value)}
                className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]' />
            </div>
          </div>

          <div>
            <label className='block text-sm font-medium text-slate-700 mb-1'>Visit type</label>
            <select value={type} onChange={(e) => setType(e.target.value)}
              className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]'>
              {TYPES.map((t) => <option key={t} value={t} className='capitalize'>{t}</option>)}
            </select>
          </div>

          {error && <p className='text-sm text-[var(--color-status-critical)]'>{error}</p>}

          <div className='flex gap-3 pt-2'>
            <button type='button' onClick={onClose}
              className='flex-1 py-2 text-sm font-medium text-slate-700 border border-[var(--color-border)] rounded-md hover:bg-slate-50'>
              Cancel
            </button>
            <button type='submit' disabled={saving}
              className='flex-1 py-2 text-sm font-medium text-white bg-[var(--color-primary)] rounded-md hover:bg-[var(--color-primary-hover)] disabled:opacity-50'>
              {saving ? 'Booking...' : 'Book appointment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
