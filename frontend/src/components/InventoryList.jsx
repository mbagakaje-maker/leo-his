import { useEffect, useState } from 'react';
import { api } from '../lib/api';

export default function InventoryList({ refreshKey }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    api.listInventory()
      .then(setItems)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [refreshKey]);

  if (loading) return <p className='text-sm text-slate-500 mt-6'>Loading inventory...</p>;
  if (error) return <p className='text-sm text-[var(--color-status-critical)] mt-6'>{error}</p>;

  if (items.length === 0) {
    return (
      <div className='mt-6 border border-dashed border-[var(--color-border)] rounded-lg p-10 text-center'>
        <p className='text-sm text-slate-500'>No inventory items yet. Add stock to get started.</p>
      </div>
    );
  }

  return (
    <div className='mt-6 bg-white border border-[var(--color-border)] rounded-lg overflow-hidden'>
      <table className='w-full text-sm'>
        <thead>
          <tr className='border-b border-[var(--color-border)] bg-slate-50 text-left text-xs font-medium text-slate-500 uppercase tracking-wide'>
            <th className='px-4 py-3'>Item</th>
            <th className='px-4 py-3'>Category</th>
            <th className='px-4 py-3'>Quantity</th>
            <th className='px-4 py-3'>Reorder level</th>
            <th className='px-4 py-3'>Expiry</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const low = item.quantity <= item.reorder_level;
            return (
              <tr key={item.id} className='border-b border-[var(--color-border)] last:border-0 hover:bg-slate-50'>
                <td className='px-4 py-3 font-medium text-[var(--color-ink)]'>{item.item_name}</td>
                <td className='px-4 py-3 text-slate-600 capitalize'>{item.category}</td>
                <td className={'px-4 py-3 font-medium ' + (low ? 'text-[var(--color-status-critical)]' : 'text-slate-700')}>
                  {item.quantity} {item.unit}{low && ' (low stock)'}
                </td>
                <td className='px-4 py-3 text-slate-600'>{item.reorder_level}</td>
                <td className='px-4 py-3 text-slate-600'>{item.expiry_date || '—'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
