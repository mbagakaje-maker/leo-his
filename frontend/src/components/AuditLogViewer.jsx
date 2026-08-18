import { useEffect, useState } from 'react';
import { api } from '../lib/api';

const TZ = 'Africa/Dar_es_Salaam';

function formatDateTime(isoString) {
  const d = new Date(isoString);
  return d.toLocaleDateString('en-GB', { timeZone: TZ, day: '2-digit', month: 'short', year: 'numeric' }) +
    ', ' + d.toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }) + ' EAT';
}

function actionColor(action) {
  if (!action) return 'text-slate-600';
  if (action.includes('deactivated') || action.includes('critical')) return 'text-[var(--color-status-critical)]';
  if (action.includes('created') || action.includes('registered') || action.includes('activated')) return 'text-[var(--color-status-active)]';
  return 'text-slate-600';
}

export default function AuditLogViewer() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api.listAuditLogs()
      .then(setLogs)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <p className='text-sm text-slate-500 mt-6'>Loading audit log...</p>;
  if (error) return <p className='text-sm text-[var(--color-status-critical)] mt-6'>{error}</p>;

  return (
    <div className='mt-6 bg-white border border-[var(--color-border)] rounded-lg overflow-hidden'>
      <table className='w-full text-sm'>
        <thead>
          <tr className='border-b border-[var(--color-border)] bg-slate-50 text-left text-xs font-medium text-slate-500 uppercase tracking-wide'>
            <th className='px-4 py-3'>Time</th>
            <th className='px-4 py-3'>Action</th>
            <th className='px-4 py-3'>Resource</th>
            <th className='px-4 py-3'>Details</th>
          </tr>
        </thead>
        <tbody>
          {logs.map((log) => (
            <tr key={log.id} className='border-b border-[var(--color-border)] last:border-0 hover:bg-slate-50'>
              <td className='px-4 py-3 text-slate-500 whitespace-nowrap'>{formatDateTime(log.created_at)}</td>
              <td className={'px-4 py-3 font-medium ' + actionColor(log.action)}>{log.action}</td>
              <td className='px-4 py-3 text-slate-600'>{log.resource_type}</td>
              <td className='px-4 py-3 text-slate-500 font-mono text-xs'>
                {log.details ? JSON.stringify(log.details) : '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
