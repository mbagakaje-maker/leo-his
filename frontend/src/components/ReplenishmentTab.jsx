import { useEffect, useState } from 'react';
import { supplyApi } from '../lib/supplyApi';
import { useAuth } from '../context/AuthContext';
import { SUPPLY_OPS, STORE_STAFF, REC_REVIEWERS } from '../lib/supplyRoles';
import { money, smallInput, primaryBtn, ghostBtn, linkBtn, dangerLink } from '../lib/supplyUtils';
import StatusPill from './StatusPill';

const URGENCY_PILL = { critical: 'critical', high: 'pending', normal: 'active' };
const STATUS_PILL = { pending: 'pending', approved: 'active', converted: 'active', rejected: 'critical', superseded: 'pending' };

function Explanation({ rec }) {
  const e = rec.explanation || {};
  const inputs = e.inputs || {};
  return (
    <div className='px-4 py-3 border-t border-[var(--color-border)] bg-slate-50'>
      <p className='text-xs text-slate-600 mb-2'>{rec.reason}</p>
      <p className='text-xs text-slate-400 mb-2'>{e.method}</p>
      <div className='grid grid-cols-4 gap-x-4 gap-y-1'>
        {Object.keys(inputs).map((k) => (
          <p key={k} className='text-xs text-slate-500'>
            <span className='text-slate-400'>{k.replace(/_/g, ' ')}:</span> {String(inputs[k])}
          </p>
        ))}
      </div>
      {rec.review_note && <p className='text-xs text-slate-500 mt-2'>Review note: {rec.review_note}</p>}
    </div>
  );
}

export default function ReplenishmentTab({ refreshKey, onChanged }) {
  const { role } = useAuth();
  const isOps = SUPPLY_OPS.includes(role);
  const canClassify = STORE_STAFF.includes(role);
  const canReview = REC_REVIEWERS.includes(role);
  const [recs, setRecs] = useState([]);
  const [suppliers, setSuppliers] = useState({});
  const [filter, setFilter] = useState('open');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const [note, setNote] = useState('');

  const load = () => {
    setLoading(true);
    Promise.all([supplyApi.listRecommendations({}), supplyApi.listSuppliers(true)])
      .then(([r, s]) => {
        const map = {};
        s.forEach((x) => { map[x.id] = x.name; });
        setSuppliers(map);
        setRecs(r);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };
  useEffect(load, [refreshKey]);

  const run = async (fn, message) => {
    setBusy(true);
    setError('');
    try {
      const result = await fn();
      onChanged(typeof message === 'function' ? message(result) : message);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const review = (rec, decision, text) => run(
    () => supplyApi.reviewRecommendation(rec.id, { decision, note: text || null }),
    'Recommendation for ' + rec.item_name + ' ' + decision + '.'
  ).then(() => { setRejecting(null); setNote(''); });

  const hasApproved = recs.some((r) => r.status === 'approved');
  const shown = recs.filter((r) => {
    if (filter === 'open') return r.status === 'pending' || r.status === 'approved';
    if (filter === 'all') return true;
    return r.status === filter;
  });

  return (
    <div className='mt-6'>
      <div className='bg-white border border-[var(--color-border)] rounded-lg p-4 mb-4'>
        <p className='text-sm font-medium text-[var(--color-ink)] mb-1'>Replenishment engine</p>
        <p className='text-xs text-slate-500'>
          Rule-based engine (rule_based_v1): reorder point = average daily use x lead time + safety stock, with the service level set by VEN class, adjusted for stock already on order and units likely to expire unused.
          Recommendations need human approval before they become draft purchase orders, which are bundled by supplier. The Week 15 AI forecasting engine will write to this same list.
        </p>
        <div className='flex flex-wrap items-center gap-3 mt-3'>
          {isOps && <button disabled={busy} onClick={() => run(() => supplyApi.generateRecommendations(), (r) => 'Evaluated ' + r.evaluated + ' items, generated ' + r.generated + ' recommendation(s).')} className={primaryBtn}>Generate recommendations</button>}
          {isOps && hasApproved && <button disabled={busy} onClick={() => run(() => supplyApi.createPosFromRecommendations(null), (r) => r.created.length + ' draft purchase order(s) created' + (r.skipped.length ? ', ' + r.skipped.length + ' item(s) skipped (no active preferred supplier).' : '.'))} className={primaryBtn}>Create draft POs from approved</button>}
          {canClassify && <button disabled={busy} onClick={() => run(() => supplyApi.classifyAbc(), (r) => 'ABC classification updated (A: ' + r.counts.A + ', B: ' + r.counts.B + ', C: ' + r.counts.C + ').')} className={ghostBtn}>Recompute ABC</button>}
          <button disabled={busy} onClick={() => supplyApi.downloadDataset(365).catch((e) => setError(e.message))} className={ghostBtn}>Download consumption dataset (CSV)</button>
          <select value={filter} onChange={(e) => setFilter(e.target.value)} className={smallInput + ' ml-auto'}>
            <option value='open'>Open (pending and approved)</option>
            <option value='pending'>Pending</option>
            <option value='approved'>Approved</option>
            <option value='converted'>Converted to PO</option>
            <option value='rejected'>Rejected</option>
            <option value='all'>All</option>
          </select>
        </div>
      </div>

      {error && <p className='text-sm text-[var(--color-status-critical)] mb-3'>{error}</p>}

      {loading ? (
        <p className='text-sm text-slate-500'>Loading recommendations...</p>
      ) : shown.length === 0 ? (
        <div className='border border-dashed border-[var(--color-border)] rounded-lg p-10 text-center'>
          <p className='text-sm text-slate-500'>No recommendations here. Use Generate recommendations to evaluate current stock.</p>
        </div>
      ) : (
        <div className='space-y-3'>
          {shown.map((r) => (
            <div key={r.id} className='bg-white border border-[var(--color-border)] rounded-lg overflow-hidden'>
              <div className='flex items-center justify-between px-4 py-3'>
                <button onClick={() => setExpanded(expanded === r.id ? null : r.id)} className='text-left'>
                  <p className='text-sm font-medium text-[var(--color-ink)]'>{r.item_name} - order {r.recommended_qty}</p>
                  <p className='text-xs text-slate-500'>
                    {r.supplier_id ? (suppliers[r.supplier_id] || 'Supplier') : 'No preferred supplier'} - {r.unit_cost ? money(r.unit_cost * r.recommended_qty) : 'cost unknown'} - engine {r.engine}
                  </p>
                </button>
                <div className='flex items-center gap-3'>
                  <StatusPill status={URGENCY_PILL[r.urgency] || 'active'}>{r.urgency}</StatusPill>
                  <StatusPill status={STATUS_PILL[r.status] || 'pending'}>{r.status}</StatusPill>
                  {r.status === 'pending' && canReview && rejecting !== r.id && (
                    <>
                      <button disabled={busy} onClick={() => review(r, 'approved')} className={linkBtn}>Approve</button>
                      <button onClick={() => { setRejecting(r.id); setNote(''); }} className={dangerLink}>Reject</button>
                    </>
                  )}
                </div>
              </div>
              {rejecting === r.id && (
                <div className='px-4 py-3 border-t border-[var(--color-border)] bg-slate-50 flex items-center gap-3'>
                  <input value={note} onChange={(e) => setNote(e.target.value)} placeholder='Reason for rejecting (required)' className={smallInput + ' flex-1'} />
                  <button onClick={() => setRejecting(null)} className='text-xs text-slate-500 hover:underline'>Back</button>
                  <button disabled={busy || note.trim().length < 3} onClick={() => review(r, 'rejected', note)}
                    className='px-3 py-1.5 text-xs font-medium text-white bg-[var(--color-status-critical)] rounded-md hover:opacity-90 disabled:opacity-50'>
                    Confirm rejection
                  </button>
                </div>
              )}
              {expanded === r.id && <Explanation rec={r} />}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
