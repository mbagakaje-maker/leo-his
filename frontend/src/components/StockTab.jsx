import { useEffect, useState } from 'react';
import { supplyApi } from '../lib/supplyApi';
import { useAuth } from '../context/AuthContext';
import { STORE_STAFF } from '../lib/supplyRoles';
import { formatDate, num, inputClass, smallInput, primaryBtn, ghostBtn, linkBtn, dangerLink, thClass } from '../lib/supplyUtils';
import StatusPill from './StatusPill';
import SupplyModal from './SupplyModal';

const STATUS_PILL = { ok: 'active', low: 'pending', out_of_stock: 'critical' };
const STATUS_LABEL = { ok: 'In stock', low: 'Low', out_of_stock: 'Out of stock' };

function PolicyModal({ item, suppliers, onClose, onSaved }) {
  const p = item.policy || {};
  const [ven, setVen] = useState(p.ven_class || 'E');
  const [isProtected, setIsProtected] = useState(Boolean(p.is_protected));
  const [lead, setLead] = useState(p.lead_time_days ?? '');
  const [safety, setSafety] = useState(p.safety_stock ?? '');
  const [maxLevel, setMaxLevel] = useState(p.max_level ?? '');
  const [pack, setPack] = useState(p.pack_size ?? 1);
  const [cost, setCost] = useState(p.unit_cost ?? '');
  const [supplier, setSupplier] = useState(p.preferred_supplier_id || '');
  const [storage, setStorage] = useState(p.storage_condition || '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await supplyApi.updatePolicy(item.id, {
        ven_class: ven,
        is_protected: isProtected,
        lead_time_days: num(lead),
        safety_stock: num(safety),
        max_level: num(maxLevel),
        pack_size: num(pack) || 1,
        unit_cost: num(cost),
        preferred_supplier_id: supplier || null,
        storage_condition: storage || null,
      });
      onSaved('Item policy saved for ' + item.item_name + '.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <SupplyModal title={'Item policy: ' + item.item_name} subtitle='These settings drive reorder points and, later, the AI optimizer.' onClose={onClose} width='max-w-lg'>
      <form onSubmit={submit} className='space-y-4'>
        <div className='grid grid-cols-2 gap-4'>
          <div>
            <label className='block text-sm font-medium text-slate-700 mb-1'>VEN class</label>
            <select value={ven} onChange={(e) => setVen(e.target.value)} className={inputClass}>
              <option value='V'>V - Vital</option>
              <option value='E'>E - Essential</option>
              <option value='N'>N - Non-essential</option>
            </select>
          </div>
          <label className='flex items-center gap-2 text-sm text-slate-700 mt-6'>
            <input type='checkbox' checked={isProtected} onChange={(e) => setIsProtected(e.target.checked)} />
            Protected (ICU / emergency)
          </label>
        </div>
        <div className='grid grid-cols-3 gap-4'>
          <div>
            <label className='block text-sm font-medium text-slate-700 mb-1'>Lead time (days)</label>
            <input type='number' min='0' value={lead} onChange={(e) => setLead(e.target.value)} placeholder='auto' className={inputClass} />
          </div>
          <div>
            <label className='block text-sm font-medium text-slate-700 mb-1'>Safety stock</label>
            <input type='number' min='0' value={safety} onChange={(e) => setSafety(e.target.value)} placeholder='auto' className={inputClass} />
          </div>
          <div>
            <label className='block text-sm font-medium text-slate-700 mb-1'>Max level</label>
            <input type='number' min='0' value={maxLevel} onChange={(e) => setMaxLevel(e.target.value)} placeholder='auto' className={inputClass} />
          </div>
        </div>
        <div className='grid grid-cols-2 gap-4'>
          <div>
            <label className='block text-sm font-medium text-slate-700 mb-1'>Pack size</label>
            <input type='number' min='1' value={pack} onChange={(e) => setPack(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label className='block text-sm font-medium text-slate-700 mb-1'>Unit cost (TZS)</label>
            <input type='number' min='0' step='0.01' value={cost} onChange={(e) => setCost(e.target.value)} className={inputClass} />
          </div>
        </div>
        <div>
          <label className='block text-sm font-medium text-slate-700 mb-1'>Preferred supplier</label>
          <select value={supplier} onChange={(e) => setSupplier(e.target.value)} className={inputClass}>
            <option value=''>None</option>
            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <div>
          <label className='block text-sm font-medium text-slate-700 mb-1'>Storage condition</label>
          <input value={storage} onChange={(e) => setStorage(e.target.value)} placeholder='e.g. Cool and dry, below 25 C' className={inputClass} />
        </div>
        {error && <p className='text-sm text-[var(--color-status-critical)]'>{error}</p>}
        <div className='flex gap-3 pt-2'>
          <button type='button' onClick={onClose} className={ghostBtn + ' flex-1'}>Cancel</button>
          <button type='submit' disabled={saving} className={primaryBtn + ' flex-1'}>{saving ? 'Saving...' : 'Save policy'}</button>
        </div>
      </form>
    </SupplyModal>
  );
}

function AdjustModal({ item, onClose, onSaved }) {
  const [counted, setCounted] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const r = await supplyApi.adjustStock(item.id, { counted_quantity: Number(counted), reason });
      onSaved('Stock adjusted by ' + r.delta + ' (variance ' + r.variance_pct + '%).');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <SupplyModal title={'Stock count: ' + item.item_name} subtitle={'System quantity: ' + item.on_hand + ' ' + (item.unit || '')} onClose={onClose}>
      <form onSubmit={submit} className='space-y-4'>
        <div>
          <label className='block text-sm font-medium text-slate-700 mb-1'>Physically counted quantity</label>
          <input type='number' required min='0' value={counted} onChange={(e) => setCounted(e.target.value)} className={inputClass} />
        </div>
        <div>
          <label className='block text-sm font-medium text-slate-700 mb-1'>Reason for the difference</label>
          <input required minLength={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder='e.g. Monthly stock take, breakage' className={inputClass} />
        </div>
        <p className='text-xs text-slate-500'>Every adjustment is recorded in the stock ledger and the audit log with your name and the reason.</p>
        {error && <p className='text-sm text-[var(--color-status-critical)]'>{error}</p>}
        <div className='flex gap-3 pt-2'>
          <button type='button' onClick={onClose} className={ghostBtn + ' flex-1'}>Cancel</button>
          <button type='submit' disabled={saving} className={primaryBtn + ' flex-1'}>{saving ? 'Saving...' : 'Post adjustment'}</button>
        </div>
      </form>
    </SupplyModal>
  );
}

function BatchesModal({ item, canManage, onClose, onChanged }) {
  const [batches, setBatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reasons, setReasons] = useState({});
  const [busyId, setBusyId] = useState(null);

  const load = () => {
    setLoading(true);
    supplyApi.listBatches({ item_id: item.id })
      .then(setBatches)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };
  useEffect(load, [item.id]);

  const writeOff = async (b) => {
    setBusyId(b.id);
    setError('');
    try {
      await supplyApi.writeOffBatch(b.id, { reason: reasons[b.id] || 'expired' });
      onChanged('Batch ' + b.batch_number + ' written off.');
      load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId(null);
    }
  };

  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Dar_es_Salaam' });

  return (
    <SupplyModal title={'Batches: ' + item.item_name} subtitle='Stock is issued first-expiry-first-out (FEFO). Expired batches are blocked from dispensing.' onClose={onClose} width='max-w-2xl'>
      {error && <p className='text-sm text-[var(--color-status-critical)] mb-3'>{error}</p>}
      {loading ? (
        <p className='text-sm text-slate-500'>Loading batches...</p>
      ) : batches.length === 0 ? (
        <p className='text-sm text-slate-500'>No batches yet. Receive goods on a purchase order, or use Reconcile ledger on the Stock tab for existing stock.</p>
      ) : (
        <div className='border border-[var(--color-border)] rounded-md overflow-hidden'>
          <table className='w-full text-sm'>
            <thead className='bg-slate-50'>
              <tr>
                <th className={thClass}>Batch</th>
                <th className={thClass}>Expiry</th>
                <th className={thClass}>Remaining</th>
                <th className={thClass}></th>
              </tr>
            </thead>
            <tbody>
              {batches.map((b) => {
                const expired = b.expiry_date && b.expiry_date < today;
                return (
                  <tr key={b.id} className='border-t border-[var(--color-border)]'>
                    <td className='px-4 py-2 font-medium text-[var(--color-ink)]'>{b.batch_number}</td>
                    <td className={'px-4 py-2 ' + (expired ? 'text-[var(--color-status-critical)] font-medium' : 'text-slate-600')}>
                      {b.expiry_date ? formatDate(b.expiry_date) : 'No expiry'}{expired ? ' (expired)' : ''}
                    </td>
                    <td className='px-4 py-2 text-slate-600'>{b.quantity_remaining} / {b.quantity_received}</td>
                    <td className='px-4 py-2 text-right'>
                      {canManage && (
                        <span className='inline-flex items-center gap-2'>
                          <select value={reasons[b.id] || 'expired'} onChange={(e) => setReasons({ ...reasons, [b.id]: e.target.value })} className={smallInput}>
                            <option value='expired'>Expired</option>
                            <option value='damaged'>Damaged</option>
                            <option value='recalled'>Recalled</option>
                          </select>
                          <button onClick={() => writeOff(b)} disabled={busyId === b.id} className={dangerLink}>Write off</button>
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <div className='flex justify-end pt-4'>
        <button onClick={onClose} className={ghostBtn}>Close</button>
      </div>
    </SupplyModal>
  );
}

export default function StockTab({ refreshKey, onChanged }) {
  const { role } = useAuth();
  const canManage = STORE_STAFF.includes(role);
  const [items, setItems] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [policyItem, setPolicyItem] = useState(null);
  const [adjustItem, setAdjustItem] = useState(null);
  const [batchItem, setBatchItem] = useState(null);

  const load = () => {
    setLoading(true);
    Promise.all([supplyApi.listItems(), supplyApi.listSuppliers()])
      .then(([i, s]) => { setItems(i); setSuppliers(s); })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };
  useEffect(load, [refreshKey]);

  const reconcile = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await supplyApi.reconcileLedger();
      onChanged('Ledger reconciled: ' + r.batches_created + ' opening batch(es) created for ' + r.units + ' unit(s).');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const unreconciled = items.filter((i) => i.unbatched > 0).length;
  const shown = items.filter((i) =>
    (!search || i.item_name.toLowerCase().includes(search.toLowerCase())) &&
    (!statusFilter || i.status === statusFilter));

  return (
    <div className='mt-6'>
      <div className='flex flex-wrap items-end gap-3 mb-4'>
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder='Search items...' className={smallInput + ' w-56'} />
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={smallInput}>
          <option value=''>All statuses</option>
          <option value='ok'>In stock</option>
          <option value='low'>Low</option>
          <option value='out_of_stock'>Out of stock</option>
        </select>
        {canManage && unreconciled > 0 && (
          <button onClick={reconcile} disabled={busy} className={primaryBtn + ' ml-auto'}>
            {busy ? 'Reconciling...' : 'Reconcile ledger (' + unreconciled + ' item' + (unreconciled === 1 ? '' : 's') + ')'}
          </button>
        )}
      </div>

      {unreconciled > 0 && (
        <p className='text-xs text-slate-500 mb-3'>
          Some stock was added before batch tracking (for example through Pharmacy Add stock). Reconcile creates an opening batch so every unit is traceable.
        </p>
      )}
      {error && <p className='text-sm text-[var(--color-status-critical)] mb-3'>{error}</p>}

      {loading ? (
        <p className='text-sm text-slate-500'>Loading stock...</p>
      ) : shown.length === 0 ? (
        <div className='border border-dashed border-[var(--color-border)] rounded-lg p-10 text-center'>
          <p className='text-sm text-slate-500'>No items found. Add stock from Pharmacy, then come back here.</p>
        </div>
      ) : (
        <div className='bg-white border border-[var(--color-border)] rounded-lg overflow-hidden'>
          <table className='w-full text-sm'>
            <thead>
              <tr className='border-b border-[var(--color-border)] bg-slate-50'>
                <th className={thClass}>Item</th>
                <th className={thClass}>On hand</th>
                <th className={thClass}>Usable</th>
                <th className={thClass}>Cover</th>
                <th className={thClass}>Next expiry</th>
                <th className={thClass}>Class</th>
                <th className={thClass}>Status</th>
                <th className={thClass}></th>
              </tr>
            </thead>
            <tbody>
              {shown.map((i) => (
                <tr key={i.id} className='border-b border-[var(--color-border)] last:border-0 hover:bg-slate-50'>
                  <td className='px-4 py-3'>
                    <p className='font-medium text-[var(--color-ink)]'>{i.item_name}</p>
                    <p className='text-xs text-slate-400'>{i.category || '-'}{i.policy && i.policy.is_protected ? ' - protected' : ''}</p>
                  </td>
                  <td className='px-4 py-3 text-slate-600'>
                    {i.on_hand} {i.unit}
                    {i.expired_qty > 0 && <span className='block text-xs text-[var(--color-status-critical)]'>{i.expired_qty} expired</span>}
                  </td>
                  <td className='px-4 py-3 text-slate-600'>{i.usable}</td>
                  <td className='px-4 py-3 text-slate-600'>{i.cover_days !== null ? i.cover_days + ' d' : '-'}</td>
                  <td className='px-4 py-3 text-slate-600'>{i.next_expiry ? formatDate(i.next_expiry) : '-'}</td>
                  <td className='px-4 py-3 text-slate-600'>
                    {(i.policy && i.policy.ven_class) || 'E'}{i.policy && i.policy.abc_class ? ' / ' + i.policy.abc_class : ''}
                  </td>
                  <td className='px-4 py-3'><StatusPill status={STATUS_PILL[i.status]}>{STATUS_LABEL[i.status]}</StatusPill></td>
                  <td className='px-4 py-3 text-right whitespace-nowrap'>
                    <button onClick={() => setBatchItem(i)} className={linkBtn}>Batches</button>
                    {canManage && (
                      <>
                        <button onClick={() => setPolicyItem(i)} className={linkBtn + ' ml-3'}>Policy</button>
                        <button onClick={() => setAdjustItem(i)} className={linkBtn + ' ml-3'}>Count</button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {policyItem && (
        <PolicyModal item={policyItem} suppliers={suppliers} onClose={() => setPolicyItem(null)}
          onSaved={(m) => { setPolicyItem(null); onChanged(m); }} />
      )}
      {adjustItem && (
        <AdjustModal item={adjustItem} onClose={() => setAdjustItem(null)}
          onSaved={(m) => { setAdjustItem(null); onChanged(m); }} />
      )}
      {batchItem && (
        <BatchesModal item={batchItem} canManage={canManage} onClose={() => setBatchItem(null)} onChanged={onChanged} />
      )}
    </div>
  );
}
