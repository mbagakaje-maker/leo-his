import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import StatusPill from './StatusPill';

const TZ = 'Africa/Dar_es_Salaam';

function formatDateTime(isoString) {
  if (!isoString) return 'Never';
  const d = new Date(isoString);
  return d.toLocaleDateString('en-GB', { timeZone: TZ, day: '2-digit', month: 'short', year: 'numeric' }) +
    ', ' + d.toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }) + ' EAT';
}

export default function UserDirectory({ search = '' }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  const load = () => {
    setLoading(true);
    api.listUsers()
      .then(setUsers)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const handleToggle = async (userId) => {
    setBusyId(userId);
    try {
      await api.toggleUserStatus(userId);
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  if (loading) return <p className='text-sm text-slate-500 mt-6'>Loading users...</p>;
  if (error) return <p className='text-sm text-[var(--color-status-critical)] mt-6'>{error}</p>;

  const term = search.trim().toLowerCase();
  const filtered = term
    ? users.filter((u) =>
        u.email.toLowerCase().includes(term) ||
        u.role.toLowerCase().includes(term) ||
        (u.department || '').toLowerCase().includes(term)
      )
    : users;

  if (filtered.length === 0) {
    return (
      <div className='mt-6 border border-dashed border-[var(--color-border)] rounded-lg p-10 text-center'>
        <p className='text-sm text-slate-500'>No staff accounts match "{search}".</p>
      </div>
    );
  }

  return (
    <div className='mt-6 bg-white border border-[var(--color-border)] rounded-lg overflow-hidden'>
      <table className='w-full text-sm'>
        <thead>
          <tr className='border-b border-[var(--color-border)] bg-slate-50 text-left text-xs font-medium text-slate-500 uppercase tracking-wide'>
            <th className='px-4 py-3'>Email</th>
            <th className='px-4 py-3'>Role</th>
            <th className='px-4 py-3'>Department</th>
            <th className='px-4 py-3'>Last login</th>
            <th className='px-4 py-3'>Status</th>
            <th className='px-4 py-3'></th>
          </tr>
        </thead>
        <tbody>
          {filtered.map((u) => (
            <tr key={u.id} className='border-b border-[var(--color-border)] last:border-0 hover:bg-slate-50'>
              <td className='px-4 py-3 font-medium text-[var(--color-ink)]'>{u.email}</td>
              <td className='px-4 py-3 text-slate-600 capitalize'>{u.role.replace('_', ' ')}</td>
              <td className='px-4 py-3 text-slate-600'>{u.department || '—'}</td>
              <td className='px-4 py-3 text-slate-600'>{formatDateTime(u.last_login)}</td>
              <td className='px-4 py-3'>
                <StatusPill status={u.is_active ? 'active' : 'critical'}>
                  {u.is_active ? 'Active' : 'Disabled'}
                </StatusPill>
              </td>
              <td className='px-4 py-3 text-right'>
                <button
                  onClick={() => handleToggle(u.id)}
                  disabled={busyId === u.id}
                  className={
                    'text-xs font-medium hover:underline disabled:opacity-50 ' +
                    (u.is_active ? 'text-[var(--color-status-critical)]' : 'text-[var(--color-status-active)]')
                  }
                >
                  {busyId === u.id ? 'Updating...' : (u.is_active ? 'Disable' : 'Enable')}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
