import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import StatusPill from './StatusPill';

const TZ = 'Africa/Dar_es_Salaam';

function calculateAge(dob) {
  const birthDate = new Date(dob);
  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const m = today.getMonth() - birthDate.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) age--;
  return age;
}

function initials(first, last) {
  return (first.charAt(0) + last.charAt(0)).toUpperCase();
}

function formatRegistered(isoString) {
  const d = new Date(isoString);
  const datePart = d.toLocaleDateString('en-GB', { timeZone: TZ, day: '2-digit', month: 'short', year: 'numeric' });
  const timePart = d.toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
  return datePart + ', ' + timePart + ' EAT';
}

export default function PatientList({ refreshKey, search, onBook }) {
  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    api.listPatients(search)
      .then((data) => { if (active) setPatients(data); })
      .catch((err) => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [search, refreshKey]);

  if (loading) {
    return <p className='text-sm text-slate-500 mt-6'>Loading patients...</p>;
  }

  if (error) {
    return <p className='text-sm text-[var(--color-status-critical)] mt-6'>{error}</p>;
  }

  if (patients.length === 0) {
    return (
      <div className='mt-6 border border-dashed border-[var(--color-border)] rounded-lg p-10 text-center'>
        <p className='text-sm text-slate-500'>No patients found. Register a new patient to get started.</p>
      </div>
    );
  }

  return (
    <div className='mt-6 bg-white border border-[var(--color-border)] rounded-lg overflow-hidden'>
      <table className='w-full text-sm'>
        <thead>
          <tr className='border-b border-[var(--color-border)] bg-slate-50 text-left text-xs font-medium text-slate-500 uppercase tracking-wide'>
            <th className='px-4 py-3'>Patient</th>
            <th className='px-4 py-3'>Age / Gender</th>
            <th className='px-4 py-3'>Phone</th>
            <th className='px-4 py-3'>Insurance</th>
            <th className='px-4 py-3'>Registered</th>
            <th className='px-4 py-3'>Status</th>
            <th className='px-4 py-3'></th>
          </tr>
        </thead>
        <tbody>
          {patients.map((p) => (
            <tr key={p.id} className='border-b border-[var(--color-border)] last:border-0 hover:bg-slate-50'>
              <td className='px-4 py-3'>
                <div className='flex items-center gap-3'>
                  <div className='w-8 h-8 rounded-full bg-[var(--color-primary)] text-white flex items-center justify-center text-xs font-medium shrink-0'>
                    {initials(p.first_name, p.last_name)}
                  </div>
                  <div>
                    <div className='font-medium text-[var(--color-ink)]'>{p.first_name} {p.last_name}</div>
                    <div className='text-xs text-slate-500'>MRN {p.id.slice(0, 8)}</div>
                  </div>
                </div>
              </td>
              <td className='px-4 py-3 text-slate-600'>{calculateAge(p.dob)} yrs, {p.gender}</td>
              <td className='px-4 py-3 text-slate-600'>{p.phone || '—'}</td>
              <td className='px-4 py-3 text-slate-600'>{p.insurance_provider || 'Self-pay'}</td>
              <td className='px-4 py-3 text-slate-600'>{formatRegistered(p.created_at)}</td>
              <td className='px-4 py-3'>
                <StatusPill status='active'>Active</StatusPill>
              </td>
              <td className='px-4 py-3 text-right'>
                <button
                  onClick={() => onBook(p)}
                  className='text-xs font-medium text-[var(--color-primary)] hover:underline'
                >
                  Book
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
