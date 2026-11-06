import { useEffect, useState } from 'react';
import { hrApi } from '../lib/hrApi';
import { useAuth } from '../context/AuthContext';
import { HR_OPS, HR_VIEW, LEAVE_APPROVERS } from '../lib/hrRoles';
import { formatDate, inputClass, smallInput, primaryBtn, ghostBtn, linkBtn, dangerLink, thClass } from '../lib/supplyUtils';
import StatusPill from './StatusPill';
import SupplyModal from './SupplyModal';
import LeaveRequestModal from './LeaveRequestModal';

const STATUS_PILL = { pending: 'pending', approved: 'active', rejected: 'critical', cancelled: 'critical' };

function AdjustModal({ onClose, onSaved }) {
  const [staff, setStaff] = useState([]);
  const [types, setTypes] = useState([]);
  const [staffId, setStaffId] = useState('');
  const [typeId, setTypeId] = useState('');
  const [days, setDays] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    hrApi.listStaff({ status: 'active' }).then(setStaff).catch((e) => setError(e.message));
    hrApi.leaveTypes().then(setTypes).catch((e) => setError(e.message));
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const b = await hrApi.adjustLeave({ staff_id: staffId, leave_type_id: typeId, days: Number(days), reason });
      onSaved('Balance adjusted. ' + b.name + ' now has ' + b.available + ' day(s) available.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <SupplyModal title='Adjust leave balance' subtitle='For carry-over, corrections or exceptions. Every adjustment is audited.' onClose={onClose}>
      <form onSubmit={submit} className='space-y-4'>
        <select required value={staffId} onChange={(e) => setStaffId(e.target.value)} className={inputClass}>
          <option value=''>Select employee</option>
          {staff.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
        </select>
        <select required value={typeId} onChange={(e) => setTypeId(e.target.value)} className={inputClass}>
          <option value=''>Select leave type</option>
          {types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <input type='number' required value={days} onChange={(e) => setDays(e.target.value)} placeholder='Days (use a minus sign to deduct)' className={inputClass} />
        <input required minLength={5} value={reason} onChange={(e) => setReason(e.target.value)} placeholder='Reason (required)' className={inputClass} />
        {error && <p className='text-sm text-[var(--color-status-critical)]'>{error}</p>}
        <div className='flex gap-3'>
          <button type='button' onClick={onClose} className={ghostBtn + ' flex-1'}>Cancel</button>
          <button type='submit' disabled={saving} className={primaryBtn + ' flex-1'}>{saving ? 'Saving...' : 'Post adjustment'}</button>
        </div>
      </form>
    </SupplyModal>
  );
}

export default function LeaveTab({ refreshKey, onChanged }) {
  const { role } = useAuth();
  const isHr = HR_OPS.includes(role);
  const canView = HR_VIEW.includes(role);
  const canDecide = LEAVE_APPROVERS.includes(role);
  const [view, setView] = useState('requests');
  const [requests, setRequests] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [staff, setStaff] = useState([]);
  const [balanceStaff, setBalanceStaff] = useState('');
  const [balances, setBalances] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const [note, setNote] = useState('');
  const [newOpen, setNewOpen] = useState(false);
  const [adjustOpen, setAdjustOpen] = useState(false);

  useEffect(() => {
    setLoading(true);
    hrApi.listLeave({ status: statusFilter })
      .then(setRequests)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [refreshKey, statusFilter]);

  useEffect(() => {
    if (canView) hrApi.listStaff({ status: 'active' }).then(setStaff).catch(() => {});
  }, []);

  useEffect(() => {
    if (view !== 'balances') return;
    setBalances(null);
    setError('');
    if (canView && !balanceStaff) return;
    hrApi.balances(canView ? balanceStaff : undefined).then(setBalances).catch((e) => setError(e.message));
  }, [view, balanceStaff, refreshKey]);

  const act = async (id, fn, message) => {
    setBusyId(id);
    setError('');
    try {
      await fn();
      setRejecting(null);
      setNote('');
      onChanged(message);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className='mt-6'>
      <div className='flex flex-wrap items-center gap-3 mb-4'>
        <div className='flex gap-1 bg-slate-100 rounded-md p-1'>
          {[['requests', 'Requests'], ['balances', 'Balances']].map(([k, label]) => (
            <button key={k} onClick={() => setView(k)} className={'px-3 py-1.5 text-xs font-medium rounded ' + (view === k ? 'bg-white text-[var(--color-primary)] shadow-sm' : 'text-slate-500')}>{label}</button>
          ))}
        </div>
        {view === 'requests' && (
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={smallInput}>
            <option value=''>All statuses</option>
            <option value='pending'>Pending</option>
            <option value='approved'>Approved</option>
            <option value='rejected'>Rejected</option>
            <option value='cancelled'>Cancelled</option>
          </select>
        )}
        {view === 'balances' && canView && (
          <select value={balanceStaff} onChange={(e) => setBalanceStaff(e.target.value)} className={smallInput}>
            <option value=''>Select employee</option>
            {staff.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
          </select>
        )}
        <span className='ml-auto flex items-center gap-3'>
          {isHr && <button onClick={() => setAdjustOpen(true)} className={ghostBtn}>Adjust balance</button>}
          <button onClick={() => setNewOpen(true)} className={primaryBtn}>+ New leave request</button>
        </span>
      </div>
      {error && <p className='text-sm text-[var(--color-status-critical)] mb-3'>{error}</p>}

      {view === 'requests' && (loading ? (
        <p className='text-sm text-slate-500'>Loading leave requests...</p>
      ) : requests.length === 0 ? (
        <div className='border border-dashed border-[var(--color-border)] rounded-lg p-10 text-center'>
          <p className='text-sm text-slate-500'>No leave requests.</p>
        </div>
      ) : (
        <div className='space-y-3'>
          {requests.map((r) => (
            <div key={r.id} className='bg-white border border-[var(--color-border)] rounded-lg overflow-hidden'>
              <div className='flex items-center justify-between px-4 py-3'>
                <div>
                  <p className='text-sm font-medium text-[var(--color-ink)]'>{r.staff_name || 'Employee'} - {r.leave_type_name}</p>
                  <p className='text-xs text-slate-500'>
                    {formatDate(r.start_date)} to {formatDate(r.end_date)} ({r.days} day{r.days === 1 ? '' : 's'})
                    {r.status === 'approved' && (r.half_pay_days > 0 || r.unpaid_days > 0)
                      ? ' - full pay ' + r.full_pay_days + ', half pay ' + r.half_pay_days + ', unpaid ' + r.unpaid_days : ''}
                  </p>
                  {r.reason && <p className='text-xs text-slate-400'>{r.reason}</p>}
                  {r.decision_note && <p className='text-xs text-slate-400'>Decision note: {r.decision_note}</p>}
                </div>
                <div className='flex items-center gap-3'>
                  <StatusPill status={STATUS_PILL[r.status] || 'pending'}>{r.status}</StatusPill>
                  {r.status === 'pending' && canDecide && rejecting !== r.id && (
                    <>
                      <button disabled={busyId === r.id} onClick={() => act(r.id, () => hrApi.approveLeave(r.id), 'Leave approved.')} className={linkBtn}>Approve</button>
                      <button onClick={() => { setRejecting(r.id); setNote(''); }} className={dangerLink}>Reject</button>
                    </>
                  )}
                  {(r.status === 'pending' || r.status === 'approved') && (
                    <button disabled={busyId === r.id} onClick={() => act(r.id, () => hrApi.cancelLeave(r.id), 'Leave cancelled.')} className={dangerLink}>Cancel</button>
                  )}
                </div>
              </div>
              {rejecting === r.id && (
                <div className='px-4 py-3 border-t border-[var(--color-border)] bg-slate-50 flex items-center gap-3'>
                  <input value={note} onChange={(e) => setNote(e.target.value)} placeholder='Reason for rejecting (required)' className={smallInput + ' flex-1'} />
                  <button onClick={() => setRejecting(null)} className='text-xs text-slate-500 hover:underline'>Back</button>
                  <button disabled={busyId === r.id || note.trim().length < 3} onClick={() => act(r.id, () => hrApi.rejectLeave(r.id, note), 'Leave rejected.')}
                    className='px-3 py-1.5 text-xs font-medium text-white bg-[var(--color-status-critical)] rounded-md disabled:opacity-50'>Confirm</button>
                </div>
              )}
            </div>
          ))}
        </div>
      ))}

      {view === 'balances' && (!balances ? (
        <p className='text-sm text-slate-500'>{canView && !balanceStaff ? 'Select an employee to see their leave balances.' : 'Loading balances...'}</p>
      ) : (
        <div className='bg-white border border-[var(--color-border)] rounded-lg overflow-hidden'>
          <p className='px-4 py-3 text-sm font-medium text-[var(--color-ink)] border-b border-[var(--color-border)]'>{balances.staff_name}</p>
          <table className='w-full text-sm'>
            <thead>
              <tr className='bg-slate-50'>
                <th className={thClass}>Leave type</th>
                <th className={thClass}>Entitlement</th>
                <th className={thClass}>Adjustments</th>
                <th className={thClass}>Used</th>
                <th className={thClass}>Pending</th>
                <th className={thClass}>Available</th>
                <th className={thClass}>Cycle</th>
              </tr>
            </thead>
            <tbody>
              {balances.balances.map((b) => (
                <tr key={b.leave_type_id} className='border-t border-[var(--color-border)]'>
                  <td className='px-4 py-2 font-medium text-[var(--color-ink)]'>{b.name}</td>
                  <td className='px-4 py-2 text-slate-600'>{b.unlimited ? 'No limit' : b.entitlement}</td>
                  <td className='px-4 py-2 text-slate-600'>{b.adjustments}</td>
                  <td className='px-4 py-2 text-slate-600'>{b.used}</td>
                  <td className='px-4 py-2 text-slate-600'>{b.pending}</td>
                  <td className='px-4 py-2 font-medium text-slate-700'>{b.unlimited ? '-' : b.available}</td>
                  <td className='px-4 py-2 text-xs text-slate-400'>{formatDate(b.cycle_start)} to {formatDate(b.cycle_end)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}

      {newOpen && <LeaveRequestModal onClose={() => setNewOpen(false)} onSaved={(m) => { setNewOpen(false); onChanged(m); }} />}
      {adjustOpen && <AdjustModal onClose={() => setAdjustOpen(false)} onSaved={(m) => { setAdjustOpen(false); onChanged(m); }} />}
    </div>
  );
}
