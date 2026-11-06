import { useEffect, useState } from 'react';
import { api } from '../lib/api';

function formatDate(dateString) {
  return new Date(dateString + 'T00:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export default function ExpensesList({ refreshKey }) {
  const [expenses, setExpenses] = useState([]);
  const [categories, setCategories] = useState([]);
  const [category, setCategory] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api.listExpenseCategories().then(setCategories).catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    const params = [];
    if (category) params.push('category=' + encodeURIComponent(category));
    if (dateFrom) params.push('date_from=' + dateFrom);
    if (dateTo) params.push('date_to=' + dateTo);
    api.listExpenses(params.join('&'))
      .then(setExpenses)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [refreshKey, category, dateFrom, dateTo]);

  const total = expenses.reduce((sum, e) => sum + e.amount, 0);

  return (
    <div className='mt-6'>
      <div className='flex flex-wrap items-end gap-3 mb-4'>
        <div>
          <label className='block text-xs text-slate-500 mb-1'>Category</label>
          <select value={category} onChange={(e) => setCategory(e.target.value)}
            className='px-2 py-1.5 text-xs border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]'>
            <option value=''>All categories</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label className='block text-xs text-slate-500 mb-1'>From</label>
          <input type='date' value={dateFrom} onChange={(e) => setDateFrom(e.target.value)}
            className='px-2 py-1.5 text-xs border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]' />
        </div>
        <div>
          <label className='block text-xs text-slate-500 mb-1'>To</label>
          <input type='date' value={dateTo} onChange={(e) => setDateTo(e.target.value)}
            className='px-2 py-1.5 text-xs border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]' />
        </div>
        <p className='ml-auto text-sm text-slate-500'>
          {expenses.length} entr{expenses.length === 1 ? 'y' : 'ies'} &middot; Total <span className='font-semibold text-[var(--color-ink)]'>TZS {total.toLocaleString()}</span>
        </p>
      </div>

      {error && <p className='text-sm text-[var(--color-status-critical)] mb-3'>{error}</p>}

      {loading ? (
        <p className='text-sm text-slate-500'>Loading expenses...</p>
      ) : expenses.length === 0 ? (
        <div className='border border-dashed border-[var(--color-border)] rounded-lg p-10 text-center'>
          <p className='text-sm text-slate-500'>No expenses recorded for this filter.</p>
        </div>
      ) : (
        <div className='bg-white border border-[var(--color-border)] rounded-lg overflow-hidden'>
          <table className='w-full text-sm'>
            <thead>
              <tr className='border-b border-[var(--color-border)] bg-slate-50 text-left text-xs font-medium text-slate-500 uppercase tracking-wide'>
                <th className='px-4 py-3'>Date</th>
                <th className='px-4 py-3'>Category</th>
                <th className='px-4 py-3'>Description</th>
                <th className='px-4 py-3'>Vendor</th>
                <th className='px-4 py-3 text-right'>Amount</th>
              </tr>
            </thead>
            <tbody>
              {expenses.map((e) => (
                <tr key={e.id} className='border-b border-[var(--color-border)] last:border-0 hover:bg-slate-50'>
                  <td className='px-4 py-3 text-slate-600'>{formatDate(e.expense_date)}</td>
                  <td className='px-4 py-3 font-medium text-[var(--color-ink)]'>{e.category}</td>
                  <td className='px-4 py-3 text-slate-600'>{e.description}</td>
                  <td className='px-4 py-3 text-slate-600'>{e.vendor || '-'}</td>
                  <td className='px-4 py-3 text-right text-slate-700'>TZS {e.amount.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
