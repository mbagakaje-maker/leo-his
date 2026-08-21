import { useState } from 'react';
import { api } from '../lib/api';

const emptyForm = {
  first_name: '', last_name: '', dob: '', gender: 'female',
  phone: '', email: '', address: '', insurance_provider: '', policy_number: '', allergies: '',
};

export default function AddPatientPanel({ open, onClose, onCreated }) {
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [duplicates, setDuplicates] = useState([]);
  const [confirmedProceed, setConfirmedProceed] = useState(false);

  if (!open) return null;

  const update = (field) => (e) => {
    setForm({ ...form, [field]: e.target.value });
    setDuplicates([]);
    setConfirmedProceed(false);
  };

  const doCreate = async () => {
    setSaving(true);
    try {
      await api.createPatient(form);
      setForm(emptyForm);
      setDuplicates([]);
      setConfirmedProceed(false);
      onCreated();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!confirmedProceed) {
      try {
        const matches = await api.checkDuplicatePatient(form.first_name, form.last_name, form.dob);
        if (matches.length > 0) {
          setDuplicates(matches);
          return;
        }
      } catch {
        // proceed if duplicate check itself fails
      }
    }

    doCreate();
  };

  return (
    <div className='fixed inset-0 z-50 flex justify-end'>
      <div className='absolute inset-0 bg-black/30' onClick={onClose} />
      <div className='relative w-full max-w-md bg-white h-full shadow-xl overflow-y-auto'>
        <div className='px-6 py-4 border-b border-[var(--color-border)] flex items-center justify-between'>
          <h2 className='text-lg font-semibold text-[var(--color-ink)]'>Register Patient</h2>
          <button onClick={onClose} className='text-slate-400 hover:text-slate-600 text-xl leading-none'>&times;</button>
        </div>

        {duplicates.length > 0 && (
          <div className='mx-6 mt-4 bg-[var(--color-status-pending-bg)] border border-[var(--color-status-pending)] rounded-md p-4'>
            <p className='text-sm font-medium text-[var(--color-status-pending)] mb-2'>
              Possible existing record{duplicates.length > 1 ? 's' : ''} found
            </p>
            <p className='text-xs text-slate-600 mb-3'>
              A patient with the same name and date of birth already exists. Please confirm this is a different person before creating a new record.
            </p>
            <div className='space-y-1.5 mb-3'>
              {duplicates.map((d) => (
                <div key={d.id} className='text-xs bg-white border border-[var(--color-border)] rounded px-2 py-1.5'>
                  {d.first_name} {d.last_name} &middot; MRN {d.id.slice(0, 8)} &middot; {d.phone || 'no phone on file'}
                </div>
              ))}
            </div>
            <button
              type='button'
              onClick={() => { setConfirmedProceed(true); setDuplicates([]); doCreate(); }}
              className='text-xs font-medium text-[var(--color-primary)] hover:underline'
            >
              This is a different person &mdash; register anyway
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className='p-6 space-y-4'>
          <div className='grid grid-cols-2 gap-4'>
            <div>
              <label className='block text-sm font-medium text-slate-700 mb-1'>First name</label>
              <input required value={form.first_name} onChange={update('first_name')}
                className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]' />
            </div>
            <div>
              <label className='block text-sm font-medium text-slate-700 mb-1'>Last name</label>
              <input required value={form.last_name} onChange={update('last_name')}
                className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]' />
            </div>
          </div>

          <div className='grid grid-cols-2 gap-4'>
            <div>
              <label className='block text-sm font-medium text-slate-700 mb-1'>Date of birth</label>
              <input type='date' required value={form.dob} onChange={update('dob')}
                className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]' />
            </div>
            <div>
              <label className='block text-sm font-medium text-slate-700 mb-1'>Gender</label>
              <select value={form.gender} onChange={update('gender')}
                className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]'>
                <option value='female'>Female</option>
                <option value='male'>Male</option>
                <option value='other'>Other</option>
              </select>
            </div>
          </div>

          <div>
            <label className='block text-sm font-medium text-slate-700 mb-1'>Phone</label>
            <input value={form.phone} onChange={update('phone')}
              className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]' />
          </div>

          <div>
            <label className='block text-sm font-medium text-slate-700 mb-1'>Email</label>
            <input type='email' value={form.email} onChange={update('email')}
              className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]' />
          </div>

          <div>
            <label className='block text-sm font-medium text-slate-700 mb-1'>Address</label>
            <input value={form.address} onChange={update('address')}
              className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]' />
          </div>

          <div>
            <label className='block text-sm font-medium text-slate-700 mb-1'>Known allergies</label>
            <input value={form.allergies} onChange={update('allergies')} placeholder='e.g. penicillin, nsaid — comma separated'
              className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]' />
            <p className='text-xs text-slate-400 mt-1'>Used by pharmacy to flag potential allergy conflicts when dispensing.</p>
          </div>

          <div className='grid grid-cols-2 gap-4'>
            <div>
              <label className='block text-sm font-medium text-slate-700 mb-1'>Insurance provider</label>
              <input value={form.insurance_provider} onChange={update('insurance_provider')}
                className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]' />
            </div>
            <div>
              <label className='block text-sm font-medium text-slate-700 mb-1'>Policy number</label>
              <input value={form.policy_number} onChange={update('policy_number')}
                className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]' />
            </div>
          </div>

          {error && <p className='text-sm text-[var(--color-status-critical)]'>{error}</p>}

          {duplicates.length === 0 && (
            <div className='flex gap-3 pt-2'>
              <button type='button' onClick={onClose}
                className='flex-1 py-2 text-sm font-medium text-slate-700 border border-[var(--color-border)] rounded-md hover:bg-slate-50'>
                Cancel
              </button>
              <button type='submit' disabled={saving}
                className='flex-1 py-2 text-sm font-medium text-white bg-[var(--color-primary)] rounded-md hover:bg-[var(--color-primary-hover)] disabled:opacity-50'>
                {saving ? 'Saving...' : 'Register patient'}
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
