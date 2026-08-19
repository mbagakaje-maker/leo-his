import { useEffect, useState } from 'react';
import { api } from '../lib/api';

const TZ = 'Africa/Dar_es_Salaam';

function formatDate(isoString) {
  const d = new Date(isoString);
  return d.toLocaleDateString('en-GB', { timeZone: TZ, day: '2-digit', month: 'short', year: 'numeric' });
}

const VITAL_LABELS = {
  '8480-6': 'Systolic BP',
  '8462-4': 'Diastolic BP',
  '8867-4': 'Heart rate',
  '9279-1': 'Resp. rate',
  '8310-5': 'Temp',
  '59408-5': 'SpO2',
};

export default function PatientHistorySidebar({ patientId, currentEncounterId }) {
  const [encounters, setEncounters] = useState([]);
  const [observations, setObservations] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!patientId) return;
    setLoading(true);
    Promise.all([
      api.listEncounters('patient_id=' + patientId),
      api.listObservations('patient_id=' + patientId),
    ])
      .then(([encs, obs]) => {
        setEncounters(encs.filter((e) => e.id !== currentEncounterId && e.status === 'finished'));
        setObservations(obs);
      })
      .finally(() => setLoading(false));
  }, [patientId]);

  const latestVitalsByCode = {};
  observations.forEach((o) => {
    if (!latestVitalsByCode[o.code] || new Date(o.observed_at) > new Date(latestVitalsByCode[o.code].observed_at)) {
      latestVitalsByCode[o.code] = o;
    }
  });
  const latestVitals = Object.values(latestVitalsByCode);

  if (loading) {
    return <p className='text-xs text-slate-400 p-4'>Loading history...</p>;
  }

  return (
    <div className='w-64 shrink-0 border-r border-[var(--color-border)] bg-slate-50 overflow-y-auto p-4'>
      <p className='text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3'>Most Recent Vitals</p>
      {latestVitals.length === 0 ? (
        <p className='text-xs text-slate-400 mb-4'>No prior vitals recorded.</p>
      ) : (
        <div className='space-y-1.5 mb-5'>
          {latestVitals.map((v) => (
            <div key={v.code} className='flex items-center justify-between text-xs'>
              <span className='text-slate-500'>{VITAL_LABELS[v.code] || v.code}</span>
              <span className={'font-medium ' + (v.abnormal ? 'text-[var(--color-status-critical)]' : 'text-slate-700')}>
                {v.value} {v.unit}
              </span>
            </div>
          ))}
        </div>
      )}

      <p className='text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3'>Past Visits</p>
      {encounters.length === 0 ? (
        <p className='text-xs text-slate-400'>No previous encounters on record.</p>
      ) : (
        <div className='space-y-3'>
          {encounters.slice(0, 8).map((enc) => (
            <div key={enc.id} className='bg-white border border-[var(--color-border)] rounded-md p-2.5'>
              <div className='flex items-center justify-between mb-1'>
                <span className='text-xs font-medium text-[var(--color-ink)]'>{enc.department}</span>
                <span className='text-xs text-slate-400'>{formatDate(enc.started_at)}</span>
              </div>
              {enc.diagnosis && (
                <p className='text-xs text-slate-600'>{enc.diagnosis}{enc.diagnosis_code ? ' (' + enc.diagnosis_code + ')' : ''}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
