import { useEffect, useState } from 'react';
import { supplyApi } from '../lib/supplyApi';
import { formatDateTime, smallInput, thClass } from '../lib/supplyUtils';

export default function MovementsTab({ refreshKey }) {
  const [items, setItems] = useState([]);
  const [rows, setRows] = useState([]);
  const [itemId, setItemId] = useState('');
  const [type, setType] = useState('');
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    supplyApi.listItems().then(setItems).catch(() => {});
  }, [refreshKey]);

  useEffect(() => {
    setLoading(true);
    supplyApi.listMovements({ item_id: itemId, type, reason, limit: 300 })
      .then(setRows)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [refreshKey, itemId, type, reason]);

  const names = {};
  items.forEach((i) => { names[i.id] = i.item_name; });

  return (
    <div className='mt-6'>
      <div className='flex flex-wrap items-center gap-3 mb-4'>
        <select value={itemId} onChange={(e) => setItemId(e.target.value)} className={smallInput}>
          <option value=''>All items</option>
          {items.map((i) => <option key={i.id} value={i.id}>{i.item_name}</option>)}
        </select>
        <select value={type} onChange={(e) => setType(e.target.value)} className={smallInput}>
          <option value=''>In and out</option>
          <option value='IN'>In</option>
          <option value='OUT'>Out</option>
        </select>
        <select value={reason} onChange={(e) => setReason(e.target.value)} className={smallInput}>
          <option value=''>All reasons</option>
          {['receipt', 'opening_balance', 'dispensed', 'issue', 'adjustment_gain', 'adjustment_loss', 'expired', 'damaged', 'recalled'].map((r) => (
            <option key={r} value={r}>{r.replace('_', ' ')}</option>
          ))}
        </select>
        <p className='ml-auto text-xs text-slate-500'>Immutable ledger. Every stock change is recorded here with who, why and the balance after.</p>
      </div>
      {error && <p className='text-sm text-[var(--color-status-critical)] mb-3'>{error}</p>}

      {loading ? (
        <p className='text-sm text-slate-500'>Loading ledger...</p>
      ) : rows.length === 0 ? (
        <div className='border border-dashed border-[var(--color-border)] rounded-lg p-10 text-center'>
          <p className='text-sm text-slate-500'>No stock movements yet.</p>
        </div>
      ) : (
        <div className='bg-white border border-[var(--color-border)] rounded-lg overflow-hidden'>
          <table className='w-full text-sm'>
            <thead>
              <tr className='border-b border-[var(--color-border)] bg-slate-50'>
                <th className={thClass}>Time</th>
                <th className={thClass}>Item</th>
                <th className={thClass}>Movement</th>
                <th className={thClass}>Reason</th>
                <th className={thClass}>Department</th>
                <th className={thClass}>Balance</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((m) => (
                <tr key={m.id} className='border-b border-[var(--color-border)] last:border-0'>
                  <td className='px-4 py-2 text-slate-600'>{formatDateTime(m.recorded_at)}</td>
                  <td className='px-4 py-2 text-slate-700'>{names[m.item_id] || '-'}</td>
                  <td className={'px-4 py-2 font-medium ' + (m.type === 'IN' ? 'text-[var(--color-status-active)]' : 'text-[var(--color-status-critical)]')}>
                    {m.type === 'IN' ? '+' : '-'}{m.quantity}
                  </td>
                  <td className='px-4 py-2 text-slate-600'>{m.reason.replace('_', ' ')}{m.purpose ? ' (' + m.purpose + ')' : ''}</td>
                  <td className='px-4 py-2 text-slate-600'>{m.department || '-'}</td>
                  <td className='px-4 py-2 text-slate-600'>{m.balance_after ?? '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
