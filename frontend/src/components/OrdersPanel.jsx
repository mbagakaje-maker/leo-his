import { useEffect, useState } from 'react';
import { api } from '../lib/api';

const ORDER_TYPES = [
  { key: 'lab', label: 'Lab test' },
  { key: 'radiology', label: 'Imaging' },
  { key: 'medication', label: 'Medication' },
  { key: 'referral', label: 'Referral' },
];

export default function OrdersPanel({ patientId, encounterId }) {
  const [orders, setOrders] = useState([]);
  const [orderType, setOrderType] = useState('lab');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = () => {
    api.listOrders('encounter_id=' + encounterId).then(setOrders).catch(() => {});
  };

  useEffect(load, [encounterId]);

  const handleAdd = async () => {
    if (!description.trim()) return;
    setError('');
    setSaving(true);
    try {
      await api.createOrder({ encounter_id: encounterId, patient_id: patientId, order_type: orderType, description });
      setDescription('');
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className='border border-[var(--color-border)] rounded-md p-4'>
      <p className='text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3'>Orders</p>

      {orders.length > 0 && (
        <div className='space-y-1.5 mb-3'>
          {orders.map((o) => (
            <div key={o.id} className='flex items-center justify-between text-xs bg-slate-50 rounded px-2 py-1.5'>
              <span className='text-slate-700'>
                <span className='font-medium capitalize'>{o.order_type}</span> &mdash; {o.description}
              </span>
              <span className='text-slate-400 capitalize'>{o.status}</span>
            </div>
          ))}
        </div>
      )}

      <div className='flex gap-2'>
        <select
          value={orderType}
          onChange={(e) => setOrderType(e.target.value)}
          className='px-2 py-1.5 text-xs border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]'
        >
          {ORDER_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
        </select>
        <input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder='e.g. Full blood count, or Amoxicillin 500mg'
          className='flex-1 px-2 py-1.5 text-xs border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]'
        />
        <button
          type='button'
          onClick={handleAdd}
          disabled={saving}
          className='px-3 py-1.5 text-xs font-medium text-white bg-[var(--color-primary)] rounded-md hover:bg-[var(--color-primary-hover)] disabled:opacity-50 whitespace-nowrap'
        >
          Add order
        </button>
      </div>
      {error && <p className='text-xs text-[var(--color-status-critical)] mt-2'>{error}</p>}
    </div>
  );
}
