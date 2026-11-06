import { useState } from 'react';
import { api } from '../lib/api';

const METHODS = ['cash', 'mpesa', 'card', 'insurance'];

export default function RecordPaymentModal({ invoice, onClose, onRecorded }) {
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('cash');
  const [reference, setReference] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  if (!invoice) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await api.recordPayment({
        patient_id: invoice.patient_id,
        invoice_id: invoice.id,
        amount: Number(amount),
        method,
        reference: reference || null,
      });
      onRecorded();
      onClose();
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
          <h2 className='text-lg font-semibold text-[var(--color-ink)]'>Record Payment</h2>
          <p className='text-sm text-slate-500 mt-0.5'>{invoice.invoice_number} &middot; Total TZS {invoice.total.toLocaleString()}</p>
        </div>
        <form onSubmit={handleSubmit} className='p-6 space-y-4'>
          <div>
            <label className='block text-sm font-medium text-slate-700 mb-1'>Amount (TZS)</label>
            <input type='number' required min='0' step='0.01' value={amount} onChange={(e) => setAmount(e.target.value)}
              className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]' />
          </div>
          <div>
            <label className='block text-sm font-medium text-slate-700 mb-1'>Payment method</label>
            <select value={method} onChange={(e) => setMethod(e.target.value)}
              className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] capitalize'>
              {METHODS.map((m) => <option key={m} value={m} className='capitalize'>{m}</option>)}
            </select>
          </div>
          <div>
            <label className='block text-sm font-medium text-slate-700 mb-1'>Reference (optional)</label>
            <input value={reference} onChange={(e) => setReference(e.target.value)} placeholder='Transaction ID, receipt number...'
              className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]' />
          </div>
          {error && <p className='text-sm text-[var(--color-status-critical)]'>{error}</p>}
          <div className='flex gap-3 pt-2'>
            <button type='button' onClick={onClose}
              className='flex-1 py-2 text-sm font-medium text-slate-700 border border-[var(--color-border)] rounded-md hover:bg-slate-50'>
              Cancel
            </button>
            <button type='submit' disabled={saving}
              className='flex-1 py-2 text-sm font-medium text-white bg-[var(--color-primary)] rounded-md hover:bg-[var(--color-primary-hover)] disabled:opacity-50'>
              {saving ? 'Recording...' : 'Record payment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
