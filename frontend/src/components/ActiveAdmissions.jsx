import { useEffect, useState } from 'react';
import { api } from '../lib/api';

const TZ = 'Africa/Dar_es_Salaam';

function daysSince(isoString) {
  const start = new Date(isoString).getTime();
  const now = Date.now();
  return Math.max(0, Math.floor((now - start) / 86400000));
}

export default function ActiveAdmissions({ refreshKey, onManage }) {
  const [admissions, setAdmissions] = useState([]);
  const [patients, setPatients] = useState({});
  const [beds, setBeds] = useState({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([api.listAdmissions('status=active'), api.listPatients(''), api.listBeds()])
      .then(([adms, pats, allBeds]) => {
        const patientMap = {};
        pats.forEach((p) => { patientMap[p.id] = p; });
        const bedMap = {};
        allBeds.forEach((b) => { bedMap[b.id] = b; });
        setPatients(patientMap);
        setBeds(bedMap);
        setAdmissions(adms);
      })
      .finally(() => setLoading(false));
  }, [refreshKey]);

  if (loading) return <p className='text-sm text-slate-500 mt-6'>Loading admissions...</p>;

  if (admissions.length === 0) {
    return (
      <div className='mt-6 border border-dashed border-[var(--color-border)] rounded-lg p-10 text-center'>
        <p className='text-sm text-slate-500'>No active admissions.</p>
      </div>
    );
  }

  return (
    <div className='mt-6 bg-white border border-[var(--color-border)] rounded-lg overflow-hidden'>
      <table className='w-full text-sm'>
        <thead>
          <tr className='border-b border-[var(--color-border)] bg-slate-50 text-left text-xs font-medium text-slate-500 uppercase tracking-wide'>
            <th className='px-4 py-3'>Patient</th>
            <th className='px-4 py-3'>Diagnosis</th>
            <th className='px-4 py-3'>Bed</th>
            <th className='px-4 py-3'>Length of stay</th>
            <th className='px-4 py-3'></th>
          </tr>
        </thead>
        <tbody>
          {admissions.map((a) => {
            const patient = patients[a.patient_id];
            const bed = beds[a.bed_id];
            return (
              <tr key={a.id} className='border-b border-[var(--color-border)] last:border-0 hover:bg-slate-50'>
                <td className='px-4 py-3 font-medium text-[var(--color-ink)]'>
                  {patient ? patient.first_name + ' ' + patient.last_name : 'Unknown'}
                </td>
                <td className='px-4 py-3 text-slate-600'>{a.diagnosis}</td>
                <td className='px-4 py-3 text-slate-600'>{bed ? bed.bed_number : '—'}</td>
                <td className='px-4 py-3 text-slate-600'>{daysSince(a.admitted_at)} day(s)</td>
                <td className='px-4 py-3 text-right'>
                  <button onClick={() => onManage(a, patient)} className='text-xs font-medium text-[var(--color-primary)] hover:underline'>
                    Manage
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
