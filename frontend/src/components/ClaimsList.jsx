import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import StatusPill from './StatusPill';

const TZ = 'Africa/Dar_es_Salaam';

function formatDate(isoString) {
  return new Date(isoString).toLocaleDateString('en-GB', { timeZone: TZ, day: '2-digit', month: 'short', year: 'numeric' });
}

const STATUS_MAP = { submitted: 'pending', approved: 'active', paid: 'active', rejected: 'critical' };

export default function ClaimsList({ refreshKey, onChanged }) {
  const [claims, setClaims] = useState([]);
  const [patients, setPatients] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [rejectingId, setRejectingId] = useState(null);
  const [reason, setReason] = useState('');

  const load = () => {
    setLoading(true);
    Promise.all([api.listClaims(), api.listPatients('')])
      .then(([cl, pats]) => {
        const patientMap = {};
        pats.forEach((p) => { patientMap[p.id] = p; });
        setPatients(patientMap);
        setClaims(cl);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(load, [refreshKey]);

  const resolve = async (id, status, rejectionReason) => {
    setBusyId(id);
    setError('');
    try {
      await api.resolveClaim(id, { status, rejection_reason: rejectionReason || null });
      setRejectingId(null);
      setReason('');
      load();
      if (onChanged) onChanged(status);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  if (loading) return <p className='text-sm text-slate-500 mt-6'>Loading claims...</p>;

  if (claims.length === 0) {
    return (
      <div className='mt-6 border border-dashed border-[var(--color-border)] rounded-lg p-10 text-center'>
        <p className='text-sm text-slate-500'>No insurance claims submitted yet.</p>
      </div>
    );
  }

  const totalPending = claims.filter((c) => c.status === 'submitted' || c.status === 'approved').reduce((s, c) => s + c.amount, 0);

  return (
    <div className='mt-6'>
      {error && <p className='text-sm text-[var(--color-status-critical)] mb-3'>{error}</p>}
      <p className='text-xs text-slate-500 mb-3'>Awaiting insurer payment: <span className='font-semibold text-[var(--color-ink)]'>TZS {totalPending.toLocaleString()}</span></p>
      <div className='space-y-3'>
        {claims.map((c) => {
          const patient = patients[c.patient_id];
          const isBusy = busyId === c.id;
          return (
            <div key={c.id} className='bg-white border border-[var(--color-border)] rounded-lg overflow-hidden'>
              <div className='flex items-center justify-between px-4 py-3'>
                <div>
                  <p className='text-sm font-medium text-[var(--color-ink)]'>
                    {patient ? patient.first_name + ' ' + patient.last_name : 'Unknown'}
                  </p>
                  <p className='text-xs text-slate-500'>
                    {c.insurer}{c.policy_number ? ' (' + c.policy_number + ')' : ''} &middot; TZS {c.amount.toLocaleString()} &middot; Submitted {formatDate(c.submitted_at)}
                  </p>
                  {c.status === 'rejected' && c.rejection_reason && (
                    <p className='text-xs text-[var(--color-status-critical)] mt-1'>Rejected: {c.rejection_reason}</p>
                  )}
                </div>
                <div className='flex items-center gap-3'>
                  <StatusPill status={STATUS_MAP[c.status] || 'pending'}>{c.status}</StatusPill>
                  {c.status === 'submitted' && rejectingId !== c.id && (
                    <>
                      <button onClick={() => resolve(c.id, 'approved')} disabled={isBusy}
                        className='text-xs font-medium text-[var(--color-status-active)] hover:underline disabled:opacity-50'>
                        Approve
                      </button>
                      <button onClick={() => { setRejectingId(c.id); setReason(''); }}
                        className='text-xs font-medium text-[var(--color-status-critical)] hover:underline'>
                        Reject
                      </button>
                    </>
                  )}
                  {c.status === 'approved' && (
                    <button onClick={() => resolve(c.id, 'paid')} disabled={isBusy}
                      className='text-xs font-medium text-[var(--color-primary)] hover:underline disabled:opacity-50'>
                      {isBusy ? 'Recording...' : 'Mark paid'}
                    </button>
                  )}
                </div>
              </div>

              {rejectingId === c.id && (
                <div className='px-4 py-3 border-t border-[var(--color-border)] bg-slate-50 space-y-2'>
                  <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder='Reason given by the insurer'
                    className='w-full px-2 py-1.5 text-xs border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]' />
                  <div className='flex items-center gap-3 justify-end'>
                    <button onClick={() => setRejectingId(null)} className='text-xs text-slate-500 hover:underline'>Cancel</button>
                    <button onClick={() => resolve(c.id, 'rejected', reason)} disabled={isBusy || !reason.trim()}
                      className='px-3 py-1.5 text-xs font-medium text-white bg-[var(--color-status-critical)] rounded-md hover:opacity-90 disabled:opacity-50'>
                      Confirm rejection
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
