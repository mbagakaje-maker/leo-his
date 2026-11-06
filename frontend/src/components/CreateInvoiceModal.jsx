import { useState } from 'react';
import { api } from '../lib/api';
import PatientActivitySummary from './PatientActivitySummary';

const DEPARTMENTS = ['OPD', 'IPD', 'Laboratory', 'Radiology', 'Pharmacy', 'Other'];
const emptyLine = { description: '', department: '', quantity: 1, unit_price: 0 };

export default function CreateInvoiceModal({ open, onClose, onCreated }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [selected, setSelected] = useState(null);
  const [lines, setLines] = useState([{ ...emptyLine }]);
  const [tax, setTax] = useState(0);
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

  const updateLine = (index, field) => (e) => {
    const isText = field === 'description' || field === 'department';
    const value = isText ? e.target.value : Number(e.target.value);
    const newLines = [...lines];
    newLines[index] = { ...newLines[index], [field]: value };
    setLines(newLines);
  };

  const addLine = () => setLines([...lines, { ...emptyLine }]);
  const removeLine = (index) => setLines(lines.length > 1 ? lines.filter((_, i) => i !== index) : lines);

  const subtotal = lines.reduce((sum, l) => sum + (l.quantity * l.unit_price || 0), 0);
  const total = subtotal + Number(tax || 0);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selected) {
      setError('Select a patient first.');
      return;
    }
    const validLines = lines.filter((l) => l.description.trim() && l.unit_price > 0);
    if (validLines.length === 0) {
      setError('Add at least one line item with a description and price.');
      return;
    }
    if (validLines.some((l) => !l.department)) {
      setError('Select a department for every line item.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      const items = validLines.map((l) => ({
        description: l.description,
        department: l.department,
        quantity: l.quantity,
        unit_price: l.unit_price,
        amount: l.quantity * l.unit_price,
      }));
      await api.createInvoice({ patient_id: selected.id, items, tax: Number(tax) || 0 });
      onCreated();
      onClose();
      setQuery('');
      setResults([]);
      setSelected(null);
      setLines([{ ...emptyLine }]);
      setTax(0);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className='fixed inset-0 z-50 flex items-center justify-center p-4'>
      <div className='absolute inset-0 bg-black/30' onClick={onClose} />
      <div className='relative w-full max-w-2xl bg-white rounded-lg shadow-xl max-h-[90vh] overflow-y-auto'>
        <div className='px-6 py-4 border-b border-[var(--color-border)]'>
          <h2 className='text-lg font-semibold text-[var(--color-ink)]'>Create Invoice</h2>
        </div>

        <form onSubmit={handleSubmit} className='p-6 space-y-4'>
          <div>
            <label className='block text-sm font-medium text-slate-700 mb-1'>Patient</label>
            {selected ? (
              <div className='flex items-center justify-between px-3 py-2 border border-[var(--color-primary)] bg-blue-50 rounded-md text-sm'>
                <span className='font-medium text-[var(--color-ink)]'>{selected.first_name} {selected.last_name}</span>
                <button type='button' onClick={() => setSelected(null)} className='text-xs text-slate-500 hover:underline'>Change</button>
              </div>
            ) : (
              <>
                <input
                  value={query}
                  onChange={(e) => handleSearch(e.target.value)}
                  placeholder='Search patient by name...'
                  className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]'
                />
                {results.length > 0 && (
                  <div className='mt-1 border border-[var(--color-border)] rounded-md overflow-hidden'>
                    {results.map((p) => (
                      <button key={p.id} type='button' onClick={() => setSelected(p)}
                        className='w-full text-left px-3 py-2 text-sm hover:bg-slate-50 border-b border-[var(--color-border)] last:border-0'>
                        {p.first_name} {p.last_name}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          {selected && (
            <div>
              <p className='text-xs font-medium text-slate-500 mb-1'>Recent billable activity (reference only)</p>
              <PatientActivitySummary patientId={selected.id} />
            </div>
          )}

          <div>
            <label className='block text-sm font-medium text-slate-700 mb-2'>Line items</label>
            <div className='grid grid-cols-12 gap-2 text-xs text-slate-500 mb-1 px-1'>
              <span className='col-span-3'>Description</span>
              <span className='col-span-3'>Department</span>
              <span className='col-span-2'>Qty</span>
              <span className='col-span-3'>Unit price (TZS)</span>
            </div>
            <div className='space-y-2'>
              {lines.map((line, i) => (
                <div key={i} className='grid grid-cols-12 gap-2 items-center'>
                  <input
                    value={line.description}
                    onChange={updateLine(i, 'description')}
                    placeholder='e.g. Malaria test'
                    className='col-span-3 px-2 py-1.5 text-xs border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]'
                  />
                  <select
                    value={line.department}
                    onChange={updateLine(i, 'department')}
                    className='col-span-3 px-2 py-1.5 text-xs border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]'
                  >
                    <option value=''>Select</option>
                    {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                  <input
                    type='number' min='1'
                    value={line.quantity}
                    onChange={updateLine(i, 'quantity')}
                    className='col-span-2 px-2 py-1.5 text-xs border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]'
                  />
                  <input
                    type='number' min='0' step='0.01'
                    value={line.unit_price}
                    onChange={updateLine(i, 'unit_price')}
                    className='col-span-3 px-2 py-1.5 text-xs border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]'
                  />
                  <button type='button' onClick={() => removeLine(i)} className='col-span-1 text-slate-400 hover:text-[var(--color-status-critical)] text-lg'>
                    &times;
                  </button>
                </div>
              ))}
            </div>
            <button type='button' onClick={addLine} className='mt-2 text-xs font-medium text-[var(--color-primary)] hover:underline'>
              + Add line item
            </button>
          </div>

          <div className='flex items-center justify-between border-t border-[var(--color-border)] pt-3'>
            <div className='flex items-center gap-2'>
              <label className='text-sm text-slate-600'>Tax (TZS)</label>
              <input type='number' min='0' value={tax} onChange={(e) => setTax(e.target.value)}
                className='w-24 px-2 py-1.5 text-xs border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]' />
            </div>
            <div className='text-right'>
              <p className='text-xs text-slate-500'>Subtotal: TZS {subtotal.toLocaleString()}</p>
              <p className='text-sm font-semibold text-[var(--color-ink)]'>Total: TZS {total.toLocaleString()}</p>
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
              {saving ? 'Creating...' : 'Create invoice'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
