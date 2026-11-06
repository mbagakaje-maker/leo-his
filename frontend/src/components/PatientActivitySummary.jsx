import { useEffect, useState } from 'react';
import { api } from '../lib/api';

const TZ = 'Africa/Dar_es_Salaam';

function formatDate(isoString) {
  return new Date(isoString).toLocaleDateString('en-GB', { timeZone: TZ, day: '2-digit', month: 'short' });
}

export default function PatientActivitySummary({ patientId }) {
  const [encounters, setEncounters] = useState([]);
  const [labs, setLabs] = useState([]);
  const [meds, setMeds] = useState([]);
  const [admissions, setAdmissions] = useState([]);
  const [radiology, setRadiology] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!patientId) return;
    setLoading(true);
    Promise.all([
      api.listEncounters('patient_id=' + patientId),
      api.listLabRequests('patient_id=' + patientId),
      api.listMedications('patient_id=' + patientId),
      api.listAdmissions('patient_id=' + patientId),
      api.listRadiologyRequests('patient_id=' + patientId),
    ])
      .then(([e, l, m, a, r]) => {
        setEncounters(e.filter((x) => x.status === 'finished').slice(0, 5));
        setLabs(l.filter((x) => x.status === 'released').slice(0, 5));
        setMeds(m.filter((x) => x.status === 'dispensed').slice(0, 5));
        setAdmissions(a.filter((x) => x.status === 'discharged').slice(0, 3));
        setRadiology(r.filter((x) => x.status === 'released').slice(0, 5));
      })
      .finally(() => setLoading(false));
  }, [patientId]);

  if (!patientId) return null;
  if (loading) return <p className='text-xs text-slate-400'>Loading patient activity...</p>;

  const hasAny = encounters.length || labs.length || meds.length || admissions.length || radiology.length;

  if (!hasAny) {
    return <p className='text-xs text-slate-400'>No completed billable activity found for this patient.</p>;
  }

  return (
    <div className='bg-slate-50 border border-[var(--color-border)] rounded-md p-3 space-y-2 max-h-48 overflow-y-auto'>
      {encounters.map((e) => (
        <div key={e.id} className='text-xs text-slate-600 flex justify-between'>
          <span>Consultation ({e.department}) &mdash; {e.diagnosis || 'No diagnosis recorded'}</span>
          <span className='text-slate-400'>{formatDate(e.started_at)}</span>
        </div>
      ))}
      {labs.map((l) => (
        <div key={l.id} className='text-xs text-slate-600 flex justify-between'>
          <span>Lab: {l.test_name}</span>
          <span className='text-slate-400'>{formatDate(l.released_at)}</span>
        </div>
      ))}
      {radiology.map((r) => (
        <div key={r.id} className='text-xs text-slate-600 flex justify-between'>
          <span>Imaging: {r.study_type}</span>
          <span className='text-slate-400'>{formatDate(r.released_at)}</span>
        </div>
      ))}
      {meds.map((m) => (
        <div key={m.id} className='text-xs text-slate-600 flex justify-between'>
          <span>Medication: {m.medication_name} &times; {m.quantity}</span>
          <span className='text-slate-400'>{formatDate(m.dispensed_at)}</span>
        </div>
      ))}
      {admissions.map((a) => (
        <div key={a.id} className='text-xs text-slate-600 flex justify-between'>
          <span>Admission &mdash; {a.diagnosis}</span>
          <span className='text-slate-400'>{formatDate(a.admitted_at)} to {formatDate(a.discharged_at)}</span>
        </div>
      ))}
    </div>
  );
}
