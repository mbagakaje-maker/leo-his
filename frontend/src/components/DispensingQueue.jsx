import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import StatusPill from './StatusPill';

const TZ = 'Africa/Dar_es_Salaam';

function formatTime(isoString) {
  const d = new Date(isoString);
  return d.toLocaleDateString('en-GB', { timeZone: TZ, day: '2-digit', month: 'short' }) + ', ' +
    d.toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
}

export default function DispensingQueue({ refreshKey, onChanged }) {
  const [meds, setMeds] = useState([]);
  const [patients, setPatients] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  const load = () => {
    setLoading(true);
    Promise.all([api.listMedications('status=active'), api.listPatients('')])
      .then(([meds, pats]) => {
        const patientMap = {};
        pats.forEach((p) => { patientMap[p.id] = p; });
        setPatients(patientMap);
        setMeds(meds);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(load, [refreshKey]);

  const handleDispense = async (id) => {
    setBusyId(id);
    setError('');
    try {
      await api.dispenseMedication(id);
      load();
      if (onChanged) onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  if (loading) return <p className='text-sm text-slate-500 mt-6'>Loading prescriptions...</p>;

  if (meds.length === 0) {
    return (
      <div className='mt-6 border border-dashed border-[var(--color-border)] rounded-lg p-10 text-center'>
        <p className='text-sm text-slate-500'>No pending prescriptions to dispense.</p>
      </div>
    );
  }

  return (
    <div className='mt-6'>
      {error && <p className='text-sm text-[var(--color-status-critical)] mb-3'>{error}</p>}
      <div className='bg-white border border-[var(--color-border)] rounded-lg overflow-hidden'>
        <table className='w-full text-sm'>
          <thead>
            <tr className='border-b border-[var(--color-border)] bg-slate-50 text-left text-xs font-medium text-slate-500 uppercase tracking-wide'>
              <th className='px-4 py-3'>Patient</th>
              <th className='px-4 py-3'>Medication</th>
              <th className='px-4 py-3'>Dosage</th>
              <th className='px-4 py-3'>Qty</th>
              <th className='px-4 py-3'>Prescribed</th>
              <th className='px-4 py-3'>Status</th>
              <th className='px-4 py-3'></th>
            </tr>
          </thead>
          <tbody>
            {meds.map((m) => {
              const patient = patients[m.patient_id];
              return (
                <tr key={m.id} className='border-b border-[var(--color-border)] last:border-0 hover:bg-slate-50'>
                  <td className='px-4 py-3 font-medium text-[var(--color-ink)]'>
                    {patient ? patient.first_name + ' ' + patient.last_name : 'Unknown'}
                  </td>
                  <td className='px-4 py-3 text-slate-600'>{m.medication_name}</td>
                  <td className='px-4 py-3 text-slate-600'>{m.dosage || '—'} {m.frequency ? ', ' + m.frequency : ''}</td>
                  <td className='px-4 py-3 text-slate-600'>{m.quantity}</td>
                  <td className='px-4 py-3 text-slate-600'>{formatTime(m.prescribed_at)}</td>
                  <td className='px-4 py-3'><StatusPill status='pending'>Active</StatusPill></td>
                  <td className='px-4 py-3 text-right'>
                    <button onClick={() => handleDispense(m.id)} disabled={busyId === m.id}
                      className='text-xs font-medium text-[var(--color-primary)] hover:underline disabled:opacity-50'>
                      {busyId === m.id ? 'Dispensing...' : 'Dispense'}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
