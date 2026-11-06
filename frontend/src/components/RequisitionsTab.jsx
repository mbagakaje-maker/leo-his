import { useEffect, useState } from 'react';
import { supplyApi } from '../lib/supplyApi';
import { useAuth } from '../context/AuthContext';
import { REQUESTERS, SUPPLY_OPS } from '../lib/supplyRoles';
import { formatDateTime, inputClass, smallInput, primaryBtn, ghostBtn, linkBtn, dangerLink } from '../lib/supplyUtils';
import StatusPill from './StatusPill';
import SupplyModal from './SupplyModal';

const STATUS_PILL = { pending: 'pending', issued: 'active', rejected: 'critical', cancelled: 'critical' };
const DEPARTMENTS = ['OPD', 'IPD', 'Laboratory', 'Radiology', 'Pharmacy', 'Maternity', 'ICU', 'Theatre', 'Administration', 'Other'];

function CreateRequisitionModal({ onClose, onSaved }) {
  const [items, setItems] = useState([]);
  const [department, setDepartment] = useState('');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState([{ item_id: '', quantity: 1 }]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    supplyApi.listItems().then(setItems).catch((e) => setError(e.message));
  }, []);

  const update = (i, field, value) => {
    const next = [...lines];
    next[i] = { ...next[i], [field]: value };
    setLines(next);
  };

  const submit = async (e) => {
    e.preventDefault();
    const valid = lines.filter((l) => l.item_id && Number(l.quantity) > 0);
    if (!department) { setError('Select the requesting department.'); return; }
    if (valid.length === 0) { setError('Add at least one item.'); return; }
    setError('');
    setSaving(true);
    try {
      await supplyApi.createRequisition({
        department,
        notes: notes || null,
        lines: valid.map((l) => ({ item_id: l.item_id, quantity: Number(l.quantity) })),
      });
      onSaved('Requisition submitted to the store.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <SupplyModal title='New requisition' subtitle='Request stock from the main store for a department.' onClose={onClose} width='max-w-lg'>
      <form onSubmit={submit} className='space-y-4'>
        <div>
          <label className='block text-sm font-medium text-slate-700 mb-1'>Department</label>
          <select value={department} onChange={(e) => setDepartment(e.target.value)} className={inputClass}>
            <option value=''>Select department</option>
            {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </div>
        <div>
          <label className='block text-sm font-medium text-slate-700 mb-2'>Items</label>
          <div className='space-y-2'>
            {lines.map((l, i) => (
              <div key={i} className='grid grid-cols-12 gap-2 items-center'>
                <select value={l.item_id} onChange={(e) => update(i, 'item_id', e.target.value)} className={smallInput + ' col-span-8'}>
                  <option value=''>Select item</option>
                  {items.map((it) => <option key={it.id} value={it.id}>{it.item_name} ({it.usable} available)</option>)}
                </select>
                <input type='number' min='1' value={l.quantity} onChange={(e) => update(i, 'quantity', e.target.value)} className={smallInput + ' col-span-3'} />
                <button type='button' onClick={() => setLines(lines.length > 1 ? lines.filter((_, k) => k !== i) : lines)}
                  className='col-span-1 text-slate-400 hover:text-[var(--color-status-critical)] text-lg'>&times;</button>
              </div>
            ))}
          </div>
          <button type='button' onClick={() => setLines([...lines, { item_id: '', quantity: 1 }])}
            className='mt-2 text-xs font-medium text-[var(--color-primary)] hover:underline'>+ Add item</button>
        </div>
        <div>
          <label className='block text-sm font-medium text-slate-700 mb-1'>Notes</label>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} className={inputClass} />
        </div>
        {error && <p className='text-sm text-[var(--color-status-critical)]'>{error}</p>}
        <div className='flex gap-3 pt-2'>
          <button type='button' onClick={onClose} className={ghostBtn + ' flex-1'}>Cancel</button>
          <button type='submit' disabled={saving} className={primaryBtn + ' flex-1'}>{saving ? 'Submitting...' : 'Submit requisition'}</button>
        </div>
      </form>
    </SupplyModal>
  );
}

export default function RequisitionsTab({ refreshKey, onChanged }) {
  const { role } = useAuth();
  const canRequest = REQUESTERS.includes(role);
  const isOps = SUPPLY_OPS.includes(role);
  const [reqs, setReqs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [issuing, setIssuing] = useState(null);
  const [issueQty, setIssueQty] = useState({});
  const [rejecting, setRejecting] = useState(null);
  const [reason, setReason] = useState('');
  const [busyId, setBusyId] = useState(null);

  const load = () => {
    setLoading(true);
    supplyApi.listRequisitions({})
      .then(setReqs)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };
  useEffect(load, [refreshKey]);

  const startIssue = (r) => {
    const map = {};
    r.items.forEach((l) => { map[l.item_id] = l.quantity_requested; });
    setIssueQty(map);
    setIssuing(r.id);
    setRejecting(null);
  };

  const act = async (id, fn, message) => {
    setBusyId(id);
    setError('');
    try {
      await fn();
      setIssuing(null);
      setRejecting(null);
      setReason('');
      onChanged(message);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className='mt-6'>
      <div className='flex items-center justify-between mb-4'>
        <p className='text-xs text-slate-500'>Departments request stock from the store. Issuing deducts stock first-expiry-first-out and records consumption for demand forecasting.</p>
        {canRequest && <button onClick={() => setCreateOpen(true)} className={primaryBtn}>+ New requisition</button>}
      </div>
      {error && <p className='text-sm text-[var(--color-status-critical)] mb-3'>{error}</p>}

      {loading ? (
        <p className='text-sm text-slate-500'>Loading requisitions...</p>
      ) : reqs.length === 0 ? (
        <div className='border border-dashed border-[var(--color-border)] rounded-lg p-10 text-center'>
          <p className='text-sm text-slate-500'>No requisitions yet.</p>
        </div>
      ) : (
        <div className='space-y-3'>
          {reqs.map((r) => (
            <div key={r.id} className='bg-white border border-[var(--color-border)] rounded-lg overflow-hidden'>
              <div className='flex items-start justify-between px-4 py-3'>
                <div>
                  <p className='text-sm font-medium text-[var(--color-ink)]'>{r.req_number} - {r.department}</p>
                  <p className='text-xs text-slate-500'>Requested by {r.requested_by_role || 'staff'} on {formatDateTime(r.created_at)}{r.notes ? ' - ' + r.notes : ''}</p>
                  <ul className='mt-2 space-y-0.5'>
                    {r.items.map((l) => (
                      <li key={l.item_id} className='text-xs text-slate-600'>
                        {l.item_name}: requested {l.quantity_requested}{r.status === 'issued' ? ', issued ' + l.quantity_issued : ''}
                      </li>
                    ))}
                  </ul>
                  {r.status === 'rejected' && r.rejection_reason && <p className='text-xs text-[var(--color-status-critical)] mt-1'>Rejected: {r.rejection_reason}</p>}
                </div>
                <div className='flex items-center gap-3'>
                  <StatusPill status={STATUS_PILL[r.status] || 'pending'}>{r.status}</StatusPill>
                  {r.status === 'pending' && isOps && (
                    <>
                      <button onClick={() => startIssue(r)} className={linkBtn}>Issue</button>
                      <button onClick={() => { setRejecting(r.id); setIssuing(null); setReason(''); }} className={dangerLink}>Reject</button>
                    </>
                  )}
                  {r.status === 'pending' && !isOps && (
                    <button disabled={busyId === r.id} onClick={() => act(r.id, () => supplyApi.cancelRequisition(r.id), r.req_number + ' cancelled.')} className={dangerLink}>Cancel</button>
                  )}
                </div>
              </div>

              {issuing === r.id && (
                <div className='px-4 py-3 border-t border-[var(--color-border)] bg-slate-50 space-y-2'>
                  {r.items.map((l) => (
                    <div key={l.item_id} className='flex items-center justify-between text-xs'>
                      <span className='text-slate-700'>{l.item_name} (requested {l.quantity_requested})</span>
                      <input type='number' min='0' max={l.quantity_requested} value={issueQty[l.item_id] ?? 0}
                        onChange={(e) => setIssueQty({ ...issueQty, [l.item_id]: e.target.value })} className={smallInput + ' w-24'} />
                    </div>
                  ))}
                  <div className='flex justify-end gap-3 pt-1'>
                    <button onClick={() => setIssuing(null)} className='text-xs text-slate-500 hover:underline'>Back</button>
                    <button disabled={busyId === r.id}
                      onClick={() => act(r.id, () => supplyApi.issueRequisition(r.id, {
                        lines: r.items.map((l) => ({ item_id: l.item_id, quantity_issued: Number(issueQty[l.item_id]) || 0 })),
                      }), r.req_number + ' issued. Stock updated.')}
                      className={primaryBtn}>
                      {busyId === r.id ? 'Issuing...' : 'Confirm issue'}
                    </button>
                  </div>
                </div>
              )}

              {rejecting === r.id && (
                <div className='px-4 py-3 border-t border-[var(--color-border)] bg-slate-50 flex items-center gap-3'>
                  <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder='Reason for rejection' className={smallInput + ' flex-1'} />
                  <button onClick={() => setRejecting(null)} className='text-xs text-slate-500 hover:underline'>Back</button>
                  <button disabled={busyId === r.id || reason.trim().length < 3}
                    onClick={() => act(r.id, () => supplyApi.rejectRequisition(r.id, reason), r.req_number + ' rejected.')}
                    className='px-3 py-1.5 text-xs font-medium text-white bg-[var(--color-status-critical)] rounded-md hover:opacity-90 disabled:opacity-50'>
                    Confirm rejection
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {createOpen && <CreateRequisitionModal onClose={() => setCreateOpen(false)} onSaved={(m) => { setCreateOpen(false); onChanged(m); }} />}
    </div>
  );
}
