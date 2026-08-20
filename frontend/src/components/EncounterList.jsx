import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import StatusPill from './StatusPill';
import PriorityBadge from './PriorityBadge';

const TZ = 'Africa/Dar_es_Salaam';

function formatTime(isoString) {
  const d = new Date(isoString);
  return d.toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
}

function waitingMinutes(isoString) {
  const started = new Date(isoString).getTime();
  const now = Date.now();
  return Math.max(0, Math.round((now - started) / 60000));
}

const VISIT_TYPE_LABELS = {
  new: 'New visit',
  followup: 'Follow-up',
  procedure: 'Procedure',
};

export default function EncounterList({ refreshKey, search = '', onOpenConsultation }) {
  const [encounters, setEncounters] = useState([]);
  const [patients, setPatients] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([api.listEncounters('status=in-progress'), api.listPatients('')])
      .then(([encs, pats]) => {
        if (!active) return;
        const patientMap = {};
        pats.forEach((p) => { patientMap[p.id] = p; });
        setPatients(patientMap);
        setEncounters(encs);
      })
      .catch((err) => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [refreshKey]);

  if (loading) return <p className='text-sm text-slate-500 mt-6'>Loading queue...</p>;
  if (error) return <p className='text-sm text-[var(--color-status-critical)] mt-6'>{error}</p>;

  const term = search.trim().toLowerCase();
  const filtered = term
    ? encounters.filter((enc) => {
        const patient = patients[enc.patient_id];
        if (!patient) return false;
        const fullName = (patient.first_name + ' ' + patient.last_name).toLowerCase();
        return fullName.includes(term);
      })
    : encounters;

  if (encounters.length === 0) {
    return (
      <div className='mt-6 border border-dashed border-[var(--color-border)] rounded-lg p-10 text-center'>
        <p className='text-sm text-slate-500'>No patients in queue. Start a consultation from the button above.</p>
      </div>
    );
  }

  if (filtered.length === 0) {
    return (
      <div className='mt-6 border border-dashed border-[var(--color-border)] rounded-lg p-10 text-center'>
        <p className='text-sm text-slate-500'>No one in the queue matches "{search}".</p>
      </div>
    );
  }

  return (
    <div className='mt-6 bg-white border border-[var(--color-border)] rounded-lg overflow-hidden'>
      <table className='w-full text-sm'>
        <thead>
          <tr className='border-b border-[var(--color-border)] bg-slate-50 text-left text-xs font-medium text-slate-500 uppercase tracking-wide'>
            <th className='px-4 py-3'>Priority</th>
            <th className='px-4 py-3'>Patient</th>
            <th className='px-4 py-3'>Visit type</th>
            <th className='px-4 py-3'>Room</th>
            <th className='px-4 py-3'>Waiting</th>
            <th className='px-4 py-3'>Status</th>
            <th className='px-4 py-3'></th>
          </tr>
        </thead>
        <tbody>
          {filtered.map((enc) => {
            const patient = patients[enc.patient_id];
            const waitMin = waitingMinutes(enc.started_at);
            return (
              <tr key={enc.id} className='border-b border-[var(--color-border)] last:border-0 hover:bg-slate-50'>
                <td className='px-4 py-3'><PriorityBadge priority={enc.priority} /></td>
                <td className='px-4 py-3 font-medium text-[var(--color-ink)]'>
                  {patient ? patient.first_name + ' ' + patient.last_name : 'Unknown patient'}
                </td>
                <td className='px-4 py-3 text-slate-600'>{VISIT_TYPE_LABELS[enc.visit_type] || enc.visit_type}</td>
                <td className='px-4 py-3 text-slate-600'>{enc.room || '—'}</td>
                <td className='px-4 py-3 text-slate-600'>{waitMin} min &middot; since {formatTime(enc.started_at)}</td>
                <td className='px-4 py-3'>
                  <StatusPill status='pending'>In progress</StatusPill>
                </td>
                <td className='px-4 py-3 text-right'>
                  <button
                    onClick={() => onOpenConsultation(enc, patient)}
                    className='text-xs font-medium text-[var(--color-primary)] hover:underline'
                  >
                    Open
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
