import { useEffect, useState } from 'react';
import { hrApi } from '../lib/hrApi';
import { useAuth } from '../context/AuthContext';
import { HR_OPS } from '../lib/hrRoles';
import { smallInput, primaryBtn, thClass } from '../lib/supplyUtils';
import StatusPill from './StatusPill';
import StaffFormModal from './StaffFormModal';
import StaffDetailModal from './StaffDetailModal';

const LICENCE_PILL = { valid: 'active', expiring: 'pending', expired: 'critical', missing: 'pending' };

export default function StaffTab({ refreshKey, onChanged }) {
  const { role } = useAuth();
  const isHr = HR_OPS.includes(role);
  const [staff, setStaff] = useState([]);
  const [meta, setMeta] = useState(null);
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [openId, setOpenId] = useState(null);

  useEffect(() => {
    hrApi.meta().then(setMeta).catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    hrApi.listStaff({ search, department, status })
      .then(setStaff)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [refreshKey, search, department, status]);

  return (
    <div className='mt-6'>
      <div className='flex flex-wrap items-center gap-3 mb-4'>
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder='Search name, ID or job title...' className={smallInput + ' w-64'} />
        <select value={department} onChange={(e) => setDepartment(e.target.value)} className={smallInput}>
          <option value=''>All departments</option>
          {meta && meta.departments.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className={smallInput}>
          <option value=''>All statuses</option>
          <option value='active'>Active</option>
          <option value='suspended'>Suspended</option>
          <option value='terminated'>Terminated</option>
        </select>
        {isHr && <button onClick={() => setAddOpen(true)} className={primaryBtn + ' ml-auto'}>+ Register staff</button>}
      </div>
      {error && <p className='text-sm text-[var(--color-status-critical)] mb-3'>{error}</p>}

      {loading ? (
        <p className='text-sm text-slate-500'>Loading staff...</p>
      ) : staff.length === 0 ? (
        <div className='border border-dashed border-[var(--color-border)] rounded-lg p-10 text-center'>
          <p className='text-sm text-slate-500'>No staff records found.</p>
        </div>
      ) : (
        <div className='bg-white border border-[var(--color-border)] rounded-lg overflow-hidden'>
          <table className='w-full text-sm'>
            <thead>
              <tr className='border-b border-[var(--color-border)] bg-slate-50'>
                <th className={thClass}>Employee</th>
                <th className={thClass}>Job and department</th>
                <th className={thClass}>Type</th>
                <th className={thClass}>Licence</th>
                <th className={thClass}>Account</th>
                <th className={thClass}>Status</th>
              </tr>
            </thead>
            <tbody>
              {staff.map((s) => (
                <tr key={s.id} onClick={() => setOpenId(s.id)} className='border-b border-[var(--color-border)] last:border-0 hover:bg-slate-50 cursor-pointer'>
                  <td className='px-4 py-3'>
                    <p className='font-medium text-[var(--color-primary)]'>{s.full_name}</p>
                    <p className='text-xs text-slate-400'>{s.employee_id}</p>
                  </td>
                  <td className='px-4 py-3 text-slate-600'>{s.job_title}<span className='block text-xs text-slate-400'>{s.department}</span></td>
                  <td className='px-4 py-3 text-slate-600 capitalize'>{s.employment_type}</td>
                  <td className='px-4 py-3'>
                    {s.licence_status === 'n/a' ? <span className='text-xs text-slate-400'>Not required</span>
                      : <StatusPill status={LICENCE_PILL[s.licence_status] || 'pending'}>{s.licence_status}</StatusPill>}
                  </td>
                  <td className='px-4 py-3 text-xs text-slate-500'>{s.linked_email || 'Not linked'}</td>
                  <td className='px-4 py-3'><StatusPill status={s.status === 'active' ? 'active' : s.status === 'suspended' ? 'pending' : 'critical'}>{s.status}</StatusPill></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {addOpen && <StaffFormModal staff={null} onClose={() => setAddOpen(false)} onSaved={(m) => { setAddOpen(false); onChanged(m); }} />}
      {openId && <StaffDetailModal staffId={openId} onClose={() => setOpenId(null)} onChanged={onChanged} />}
    </div>
  );
}
