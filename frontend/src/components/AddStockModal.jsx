import { useState } from 'react';
import { api } from '../lib/api';

export default function AddStockModal({ open, onClose, onAdded }) {
  const [itemName, setItemName] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState('units');
  const [reorderLevel, setReorderLevel] = useState(10);
  const [expiryDate, setExpiryDate] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await api.addInventoryItem({
        item_name: itemName,
        category: 'medication',
        quantity: Number(quantity),
        unit,
        reorder_level: Number(reorderLevel),
        expiry_date: expiryDate || null,
      });
      onAdded();
      onClose();
      setItemName('');
      setQuantity('');
      setExpiryDate('');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className='fixed inset-0 z-50 flex items-center justify-center'>
      <div className='absolute inset-0 bg-black/30' onClick={onClose} />
      <div className='relative w-full max-w-sm bg-white rounded-lg shadow-xl'>
        <div className='px-6 py-4 border-b border-[var(--color-border)]'>
          <h2 className='text-lg font-semibold text-[var(--color-ink)]'>Add Stock</h2>
        </div>
        <form onSubmit={handleSubmit} className='p-6 space-y-4'>
          <div>
            <label className='block text-sm font-medium text-slate-700 mb-1'>Item name</label>
            <input required value={itemName} onChange={(e) => setItemName(e.target.value)} placeholder='e.g. Amoxicillin 500mg'
              className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]' />
          </div>
          <div className='grid grid-cols-2 gap-4'>
            <div>
              <label className='block text-sm font-medium text-slate-700 mb-1'>Quantity</label>
              <input type='number' required min='0' value={quantity} onChange={(e) => setQuantity(e.target.value)}
                className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]' />
            </div>
            <div>
              <label className='block text-sm font-medium text-slate-700 mb-1'>Unit</label>
              <input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder='e.g. tablets, vials'
                className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]' />
            </div>
          </div>
          <div className='grid grid-cols-2 gap-4'>
            <div>
              <label className='block text-sm font-medium text-slate-700 mb-1'>Reorder level</label>
              <input type='number' min='0' value={reorderLevel} onChange={(e) => setReorderLevel(e.target.value)}
                className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]' />
            </div>
            <div>
              <label className='block text-sm font-medium text-slate-700 mb-1'>Expiry date</label>
              <input type='date' value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)}
                className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]' />
            </div>
          </div>
          {error && <p className='text-sm text-[var(--color-status-critical)]'>{error}</p>}
          <div className='flex gap-3 pt-2'>
            <button type='button' onClick={onClose}
              className='flex-1 py-2 text-sm font-medium text-slate-700 border border-[var(--color-border)] rounded-md hover:bg-slate-50'>
              Cancel
            </button>
            <button type='submit' disabled={saving}
              className='flex-1 py-2 text-sm font-medium text-white bg-[var(--color-primary)] rounded-md hover:bg-[var(--color-primary-hover)] disabled:opacity-50'>
              {saving ? 'Adding...' : 'Add stock'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
