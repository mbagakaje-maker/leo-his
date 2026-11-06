import { useEffect, useState } from 'react';
import { api } from '../lib/api';

function todayEat() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Dar_es_Salaam' });
}

export default function AddExpenseModal({ open, onClose, onSaved }) {
  const [categories, setCategories] = useState([]);
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [vendor, setVendor] = useState('');
  const [amount, setAmount] = useState('');
  const [expenseDate, setExpenseDate] = useState(todayEat());
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    api.listExpenseCategories().then(setCategories).catch(() => {});
    setExpenseDate(todayEat());
  }, [open]);

  if (!open) return null;

  const reset = () => {
    setCategory('');
    setDescription('');
    setVendor('');
    setAmount('');
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await api.createExpense({
        category,
        description,
        vendor: vendor || null,
        amount: Number(amount),
        expense_date: expenseDate,
      });
      onSaved();
      reset();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className='fixed inset-0 z-50 flex items-center justify-center p-4'>
      <div className='absolute inset-0 bg-black/30' onClick={onClose} />
      <div className='relative w-full max-w-md bg-white rounded-lg shadow-xl'>
        <div className='px-6 py-4 border-b border-[var(--color-border)]'>
          <h2 className='text-lg font-semibold text-[var(--color-ink)]'>Record Expense</h2>
        </div>
        <form onSubmit={handleSubmit} className='p-6 space-y-4'>
          <div className='grid grid-cols-2 gap-4'>
            <div>
              <label className='block text-sm font-medium text-slate-700 mb-1'>Category</label>
              <select required value={category} onChange={(e) => setCategory(e.target.value)}
                className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]'>
                <option value=''>Select category</option>
                {categories.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className='block text-sm font-medium text-slate-700 mb-1'>Date</label>
              <input type='date' required max={todayEat()} value={expenseDate} onChange={(e) => setExpenseDate(e.target.value)}
                className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]' />
            </div>
          </div>

          <div>
            <label className='block text-sm font-medium text-slate-700 mb-1'>Description</label>
            <input required value={description} onChange={(e) => setDescription(e.target.value)} placeholder='e.g. Monthly electricity bill'
              className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]' />
          </div>

          <div className='grid grid-cols-2 gap-4'>
            <div>
              <label className='block text-sm font-medium text-slate-700 mb-1'>Vendor / payee</label>
              <input value={vendor} onChange={(e) => setVendor(e.target.value)} placeholder='e.g. TANESCO'
                className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]' />
            </div>
            <div>
              <label className='block text-sm font-medium text-slate-700 mb-1'>Amount (TZS)</label>
              <input type='number' required min='1' step='0.01' value={amount} onChange={(e) => setAmount(e.target.value)}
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
              {saving ? 'Saving...' : 'Record expense'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
