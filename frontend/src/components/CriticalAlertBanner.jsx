import { useEffect, useState } from 'react';
import { api } from '../lib/api';

export default function CriticalAlertBanner() {
  const [labAlerts, setLabAlerts] = useState([]);
  const [radAlerts, setRadAlerts] = useState([]);
  const [busyId, setBusyId] = useState(null);

  const load = () => {
    api.listCriticalAlerts().then(setLabAlerts).catch(() => {});
    api.listRadiologyCriticalAlerts().then(setRadAlerts).catch(() => {});
  };

  useEffect(load, []);

  const handleAcknowledgeLab = async (id) => {
    setBusyId(id);
    try {
      await api.acknowledgeCritical(id);
      load();
    } finally {
      setBusyId(null);
    }
  };

  const handleAcknowledgeRad = async (id) => {
    setBusyId(id);
    try {
      await api.acknowledgeRadiologyCritical(id);
      load();
    } finally {
      setBusyId(null);
    }
  };

  if (labAlerts.length === 0 && radAlerts.length === 0) return null;

  return (
    <div className='mb-4 space-y-2'>
      {labAlerts.map((a) => (
        <div key={'lab-' + a.id} className='flex items-center justify-between bg-[var(--color-status-critical-bg)] border border-[var(--color-status-critical)] rounded-md px-4 py-3'>
          <div>
            <p className='text-sm font-semibold text-[var(--color-status-critical)]'>
              &#9888; CRITICAL LAB RESULT &mdash; {a.test_name}: {a.result_value} {a.result_unit}
            </p>
            <p className='text-xs text-slate-600 mt-0.5'>
              Reference range: {a.reference_range || 'N/A'} &middot; Released {new Date(a.released_at).toLocaleString()}
            </p>
          </div>
          <button
            onClick={() => handleAcknowledgeLab(a.id)}
            disabled={busyId === a.id}
            className='px-3 py-1.5 text-xs font-medium text-white bg-[var(--color-status-critical)] rounded-md hover:opacity-90 disabled:opacity-50 whitespace-nowrap'
          >
            {busyId === a.id ? 'Acknowledging...' : 'Acknowledge'}
          </button>
        </div>
      ))}
      {radAlerts.map((a) => (
        <div key={'rad-' + a.id} className='flex items-center justify-between bg-[var(--color-status-critical-bg)] border border-[var(--color-status-critical)] rounded-md px-4 py-3'>
          <div>
            <p className='text-sm font-semibold text-[var(--color-status-critical)]'>
              &#9888; CRITICAL IMAGING FINDING &mdash; {a.study_type}
            </p>
            <p className='text-xs text-slate-600 mt-0.5'>
              {a.report_text} &middot; Released {new Date(a.released_at).toLocaleString()}
            </p>
          </div>
          <button
            onClick={() => handleAcknowledgeRad(a.id)}
            disabled={busyId === a.id}
            className='px-3 py-1.5 text-xs font-medium text-white bg-[var(--color-status-critical)] rounded-md hover:opacity-90 disabled:opacity-50 whitespace-nowrap'
          >
            {busyId === a.id ? 'Acknowledging...' : 'Acknowledge'}
          </button>
        </div>
      ))}
    </div>
  );
}
