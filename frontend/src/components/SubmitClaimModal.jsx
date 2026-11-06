import { useState } from 'react';
import { api } from '../lib/api';

export default function SubmitClaimModal({ open, onClose, onSubmitted }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [selected, setSelected] = useState(null);
  const [invoices, setInvoices] = useState([]);
  const [invoiceId, setInvoiceId] = useState('');
  const [insurer, setInsurer] = useState('');
  const [policyNumber, setPolicyNumber] = useState('');
  const [amount, setAmount] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const handleSearch = async (term) => {
    setQuery(term);
    setSelected(null);
    if (term.trim().length < 2) {
      setResults([]);
      return;
    }
    try {
      const data = await api.listPatients(term);
      setResults(data.slice(0, 6));
    } catch {
      setResults([]);
    }
  };

  const selectPatient = async (p) => {
    setSelected(p);
    setResults([]);
    setInsurer(p.insurance_provider || '');
    setPolicyNumber(p.policy_number || '');
    setInvoiceId('');
    setAmount('');
    try {
      const inv = await api.listInvoices('patient_id=' + p.id);
      setInvoices(inv.filter((i) => i.status !== 'paid'));
    } catch {
      setInvoices([]);
    }
  };

  const selectInvoice = (id) => {
    setInvoiceId(id);
    const inv = invoices.find((i) => i.id === id);
    if (inv) setAmount(String(inv.total));
  };

  const reset = () => {
    setQuery('');
    setResults([]);
    setSelected(null);
    setInvoices([]);
    setInvoiceId('');
    setInsurer('');
    setPolicyNumber('');
    setAmount('');
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selected) {
      setError('Select a patient first.');
      return;
    }
    if (!invoiceId) {
      setError('Select the invoice this claim is for.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await api.submitClaim({
        patient_id: selected.id,
        invoice_id: invoiceId,
        insurer,
        policy_number: policyNumber || null,
        amount: Number(amount),
      });
      onSubmitted();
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
      <div className='relative w-full max-w-md bg-white rounded-lg shadow-xl max-h-[90vh] overflow-y-auto'>
        <div className='px-6 py-4 border-b border-[var(--color-border)]'>
          <h2 className='text-lg font-semibold text-[var(--color-ink)]'>Submit Insurance Claim</h2>
        </div>
        <form onSubmit={handleSubmit} className='p-6 space-y-4'>
          <div>
            <label className='block text-sm font-medium text-slate-700 mb-1'>Patient</label>
            {selected ? (
              <div className='flex items-center justify-between px-3 py-2 border border-[var(--color-primary)] bg-blue-50 rounded-md text-sm'>
                <span className='font-medium text-[var(--color-ink)]'>{selected.first_name} {selected.last_name}</span>
                <button type='button' onClick={reset} className='text-xs text-slate-500 hover:underline'>Change</button>
              </div>
            ) : (
              <>
                <input value={query} onChange={(e) => handleSearch(e.target.value)} placeholder='Search patient by name...'
                  className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]' />
                {results.length > 0 && (
                  <div className='mt-1 border border-[var(--color-border)] rounded-md overflow-hidden'>
                    {results.map((p) => (
                      <button key={p.id} type='button' onClick={() => selectPatient(p)}
                        className='w-full text-left px-3 py-2 text-sm hover:bg-slate-50 border-b border-[var(--color-border)] last:border-0'>
                        {p.first_name} {p.last_name}{p.insurance_provider ? ' - ' + p.insurance_provider : ''}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          {selected && (
            <>
              <div>
                <label className='block text-sm font-medium text-slate-700 mb-1'>Invoice</label>
                <select value={invoiceId} onChange={(e) => selectInvoice(e.target.value)}
                  className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]'>
                  <option value=''>{invoices.length ? 'Select unpaid invoice' : 'No unpaid invoices for this patient'}</option>
                  {invoices.map((i) => (
                    <option key={i.id} value={i.id}>{i.invoice_number} - TZS {i.total.toLocaleString()}</option>
                  ))}
                </select>
              </div>

              <div className='grid grid-cols-2 gap-4'>
                <div>
                  <label className='block text-sm font-medium text-slate-700 mb-1'>Insurer</label>
                  <input required value={insurer} onChange={(e) => setInsurer(e.target.value)} placeholder='e.g. NHIF'
                    className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]' />
                </div>
                <div>
                  <label className='block text-sm font-medium text-slate-700 mb-1'>Policy number</label>
                  <input value={policyNumber} onChange={(e) => setPolicyNumber(e.target.value)}
                    className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]' />
                </div>
              </div>

              <div>
                <label className='block text-sm font-medium text-slate-700 mb-1'>Claim amount (TZS)</label>
                <input type='number' required min='1' value={amount} onChange={(e) => setAmount(e.target.value)}
                  className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]' />
              </div>
            </>
          )}

          {error && <p className='text-sm text-[var(--color-status-critical)]'>{error}</p>}

          <div className='flex gap-3 pt-2'>
            <button type='button' onClick={onClose}
              className='flex-1 py-2 text-sm font-medium text-slate-700 border border-[var(--color-border)] rounded-md hover:bg-slate-50'>
              Cancel
            </button>
            <button type='submit' disabled={saving}
              className='flex-1 py-2 text-sm font-medium text-white bg-[var(--color-primary)] rounded-md hover:bg-[var(--color-primary-hover)] disabled:opacity-50'>
              {saving ? 'Submitting...' : 'Submit claim'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
