import { useEffect, useState } from 'react';
import { supplyApi } from '../lib/supplyApi';
import { useAuth } from '../context/AuthContext';
import { SUPPLY_OPS, PO_APPROVERS, PO_CANCELLERS } from '../lib/supplyRoles';
import { formatDate, money, smallInput, primaryBtn, linkBtn, dangerLink, thClass } from '../lib/supplyUtils';
import StatusPill from './StatusPill';
import CreatePurchaseOrderModal from './CreatePurchaseOrderModal';
import ReceiveGoodsModal from './ReceiveGoodsModal';

const STATUS_PILL = { draft: 'pending', pending: 'pending', approved: 'active', ordered: 'active', partially_received: 'pending', received: 'active', cancelled: 'critical' };
const STATUS_LABEL = { draft: 'Draft', pending: 'Awaiting approval', approved: 'Approved', ordered: 'Ordered', partially_received: 'Part received', received: 'Received', cancelled: 'Cancelled' };

export default function PurchaseOrdersTab({ refreshKey, onChanged }) {
  const { role } = useAuth();
  const isOps = SUPPLY_OPS.includes(role);
  const canApprove = PO_APPROVERS.includes(role);
  const canCancel = PO_CANCELLERS.includes(role);
  const [orders, setOrders] = useState([]);
  const [suppliers, setSuppliers] = useState({});
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [expanded, setExpanded] = useState(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [receiving, setReceiving] = useState(null);
  const [reasonFor, setReasonFor] = useState(null);
  const [reasonText, setReasonText] = useState('');

  const load = () => {
    setLoading(true);
    Promise.all([supplyApi.listPurchaseOrders({ status: statusFilter }), supplyApi.listSuppliers(true)])
      .then(([o, s]) => {
        const map = {};
        s.forEach((x) => { map[x.id] = x.name; });
        setSuppliers(map);
        setOrders(o);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };
  useEffect(load, [refreshKey, statusFilter]);

  const act = async (id, fn, message) => {
    setBusyId(id);
    setError('');
    try {
      await fn();
      setReasonFor(null);
      setReasonText('');
      onChanged(message);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className='mt-6'>
      <div className='flex items-center gap-3 mb-4'>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={smallInput}>
          <option value=''>All statuses</option>
          {Object.keys(STATUS_LABEL).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
        {isOps && <button onClick={() => setCreateOpen(true)} className={primaryBtn + ' ml-auto'}>+ New purchase order</button>}
      </div>
      {error && <p className='text-sm text-[var(--color-status-critical)] mb-3'>{error}</p>}

      {loading ? (
        <p className='text-sm text-slate-500'>Loading purchase orders...</p>
      ) : orders.length === 0 ? (
        <div className='border border-dashed border-[var(--color-border)] rounded-lg p-10 text-center'>
          <p className='text-sm text-slate-500'>No purchase orders yet.</p>
        </div>
      ) : (
        <div className='space-y-3'>
          {orders.map((po) => {
            const busy = busyId === po.id;
            const isOpen = expanded === po.id;
            return (
              <div key={po.id} className='bg-white border border-[var(--color-border)] rounded-lg overflow-hidden'>
                <div className='flex items-center justify-between px-4 py-3'>
                  <button onClick={() => setExpanded(isOpen ? null : po.id)} className='text-left'>
                    <p className='text-sm font-medium text-[var(--color-ink)]'>
                      {po.po_number} <span className='text-xs text-slate-400 font-normal'>{po.source === 'recommendation' ? '(from recommendations)' : ''}</span>
                    </p>
                    <p className='text-xs text-slate-500'>
                      {suppliers[po.supplier_id] || 'Unknown supplier'} - {money(po.total)} - {po.items.length} item(s) - expected {formatDate(po.expected_delivery_date)}
                    </p>
                  </button>
                  <div className='flex items-center gap-3'>
                    <StatusPill status={STATUS_PILL[po.status] || 'pending'}>{STATUS_LABEL[po.status] || po.status}</StatusPill>
                    <button onClick={() => supplyApi.downloadPoPdf(po.id, po.po_number)} className={linkBtn}>PDF</button>
                    {po.status === 'draft' && isOps && (
                      <button disabled={busy} onClick={() => act(po.id, () => supplyApi.submitPo(po.id), po.po_number + ' submitted for approval.')} className={linkBtn}>Submit for approval</button>
                    )}
                    {po.status === 'pending' && canApprove && (
                      <button disabled={busy} onClick={() => act(po.id, () => supplyApi.approvePo(po.id), po.po_number + ' approved.')} className={linkBtn}>Approve</button>
                    )}
                    {po.status === 'approved' && isOps && (
                      <button disabled={busy} onClick={() => act(po.id, () => supplyApi.orderPo(po.id), po.po_number + ' marked as ordered.')} className={linkBtn}>Mark as ordered</button>
                    )}
                    {(po.status === 'ordered' || po.status === 'partially_received') && isOps && (
                      <button onClick={() => setReceiving(po)} className={linkBtn}>Receive goods</button>
                    )}
                    {po.status === 'partially_received' && isOps && (
                      <button onClick={() => { setReasonFor({ id: po.id, kind: 'close' }); setReasonText(''); }} className={dangerLink}>Close short</button>
                    )}
                    {['draft', 'pending', 'approved', 'ordered'].includes(po.status) && canCancel && (
                      <button onClick={() => { setReasonFor({ id: po.id, kind: 'cancel' }); setReasonText(''); }} className={dangerLink}>Cancel</button>
                    )}
                  </div>
                </div>

                {reasonFor && reasonFor.id === po.id && (
                  <div className='px-4 py-3 border-t border-[var(--color-border)] bg-slate-50 flex items-center gap-3'>
                    <input value={reasonText} onChange={(e) => setReasonText(e.target.value)} placeholder={reasonFor.kind === 'cancel' ? 'Reason for cancelling' : 'Reason for closing short'} className={smallInput + ' flex-1'} />
                    <button onClick={() => setReasonFor(null)} className='text-xs text-slate-500 hover:underline'>Back</button>
                    <button disabled={busy || reasonText.trim().length < 3}
                      onClick={() => act(po.id,
                        () => (reasonFor.kind === 'cancel' ? supplyApi.cancelPo(po.id, reasonText) : supplyApi.closePoShort(po.id, reasonText)),
                        po.po_number + (reasonFor.kind === 'cancel' ? ' cancelled.' : ' closed short.'))}
                      className='px-3 py-1.5 text-xs font-medium text-white bg-[var(--color-status-critical)] rounded-md hover:opacity-90 disabled:opacity-50'>
                      Confirm
                    </button>
                  </div>
                )}

                {isOpen && (
                  <div className='px-4 py-3 border-t border-[var(--color-border)] bg-slate-50'>
                    <table className='w-full text-xs'>
                      <thead>
                        <tr className='text-slate-500 text-left'>
                          <th className='py-1'>Item</th>
                          <th className='py-1'>Ordered</th>
                          <th className='py-1'>Received</th>
                          <th className='py-1'>Unit cost</th>
                          <th className='py-1'>Line total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {po.items.map((l) => (
                          <tr key={l.item_id} className='border-t border-[var(--color-border)]'>
                            <td className='py-1.5 text-slate-700'>{l.item_name}</td>
                            <td className='py-1.5 text-slate-600'>{l.quantity_ordered} {l.unit || ''}</td>
                            <td className='py-1.5 text-slate-600'>{l.quantity_received}</td>
                            <td className='py-1.5 text-slate-600'>{money(l.unit_cost)}</td>
                            <td className='py-1.5 text-slate-600'>{money(l.line_total)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {po.notes && <p className='text-xs text-slate-500 mt-2'>Notes: {po.notes}</p>}
                    {po.status_note && <p className='text-xs text-slate-500 mt-1'>Status note: {po.status_note}</p>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {createOpen && <CreatePurchaseOrderModal onClose={() => setCreateOpen(false)} onSaved={(m) => { setCreateOpen(false); onChanged(m); }} />}
      {receiving && (
        <ReceiveGoodsModal po={receiving} onClose={() => setReceiving(null)}
          onReceived={(r) => {
            setReceiving(null);
            const extra = r.warnings && r.warnings.length ? ' Warning: ' + r.warnings.join(' ') : '';
            onChanged('Goods receipt ' + r.grn_number + ' posted. Stock updated.' + extra);
          }} />
      )}
    </div>
  );
}
