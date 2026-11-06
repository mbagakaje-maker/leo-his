import { useEffect, useState } from 'react';
import { supplyApi } from '../lib/supplyApi';
import { inputClass, smallInput, primaryBtn, ghostBtn } from '../lib/supplyUtils';
import SupplyModal from './SupplyModal';

export default function CreatePurchaseOrderModal({ onClose, onSaved }) {
  const [suppliers, setSuppliers] = useState([]);
  const [items, setItems] = useState([]);
  const [supplierId, setSupplierId] = useState('');
  const [expected, setExpected] = useState('');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState([{ item_id: '', quantity: 1, unit_cost: 0 }]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([supplyApi.listSuppliers(), supplyApi.listItems()])
      .then(([s, i]) => { setSuppliers(s); setItems(i); })
      .catch((e) => setError(e.message));
  }, []);

  const updateLine = (index, field, value) => {
    const next = [...lines];
    next[index] = { ...next[index], [field]: value };
    if (field === 'item_id') {
      const item = items.find((i) => i.id === value);
      if (item && item.unit_cost) next[index].unit_cost = item.unit_cost;
    }
    setLines(next);
  };

  const total = lines.reduce((sum, l) => sum + (Number(l.quantity) * Number(l.unit_cost) || 0), 0);

  const submit = async (e) => {
    e.preventDefault();
    const valid = lines.filter((l) => l.item_id && Number(l.quantity) > 0);
    if (!supplierId) { setError('Select a supplier.'); return; }
    if (valid.length === 0) { setError('Add at least one item.'); return; }
    setError('');
    setSaving(true);
    try {
      await supplyApi.createPurchaseOrder({
        supplier_id: supplierId,
        expected_delivery_date: expected || null,
        notes: notes || null,
        lines: valid.map((l) => ({ item_id: l.item_id, quantity: Number(l.quantity), unit_cost: Number(l.unit_cost) || 0 })),
      });
      onSaved('Purchase order created as a draft. Submit it for approval when ready.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <SupplyModal title='New purchase order' onClose={onClose} width='max-w-2xl'>
      <form onSubmit={submit} className='space-y-4'>
        <div className='grid grid-cols-2 gap-4'>
          <div>
            <label className='block text-sm font-medium text-slate-700 mb-1'>Supplier</label>
            <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className={inputClass}>
              <option value=''>Select supplier</option>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div>
            <label className='block text-sm font-medium text-slate-700 mb-1'>Expected delivery (optional)</label>
            <input type='date' value={expected} onChange={(e) => setExpected(e.target.value)} className={inputClass} />
          </div>
        </div>

        <div>
          <label className='block text-sm font-medium text-slate-700 mb-2'>Items</label>
          <div className='space-y-2'>
            {lines.map((l, i) => (
              <div key={i} className='grid grid-cols-12 gap-2 items-center'>
                <select value={l.item_id} onChange={(e) => updateLine(i, 'item_id', e.target.value)} className={smallInput + ' col-span-6'}>
                  <option value=''>Select item</option>
                  {items.map((it) => <option key={it.id} value={it.id}>{it.item_name} ({it.usable} in stock)</option>)}
                </select>
                <input type='number' min='1' value={l.quantity} onChange={(e) => updateLine(i, 'quantity', e.target.value)} className={smallInput + ' col-span-2'} />
                <input type='number' min='0' step='0.01' value={l.unit_cost} onChange={(e) => updateLine(i, 'unit_cost', e.target.value)} className={smallInput + ' col-span-3'} />
                <button type='button' onClick={() => setLines(lines.length > 1 ? lines.filter((_, k) => k !== i) : lines)}
                  className='col-span-1 text-slate-400 hover:text-[var(--color-status-critical)] text-lg'>&times;</button>
              </div>
            ))}
          </div>
          <p className='text-xs text-slate-400 mt-1'>Columns: item, quantity, unit cost (TZS)</p>
          <button type='button' onClick={() => setLines([...lines, { item_id: '', quantity: 1, unit_cost: 0 }])}
            className='mt-2 text-xs font-medium text-[var(--color-primary)] hover:underline'>+ Add item</button>
        </div>

        <div>
          <label className='block text-sm font-medium text-slate-700 mb-1'>Notes</label>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} className={inputClass} />
        </div>

        <p className='text-right text-sm font-semibold text-[var(--color-ink)]'>Total: TZS {total.toLocaleString()}</p>
        {error && <p className='text-sm text-[var(--color-status-critical)]'>{error}</p>}
        <div className='flex gap-3 pt-2'>
          <button type='button' onClick={onClose} className={ghostBtn + ' flex-1'}>Cancel</button>
          <button type='submit' disabled={saving} className={primaryBtn + ' flex-1'}>{saving ? 'Creating...' : 'Create draft'}</button>
        </div>
      </form>
    </SupplyModal>
  );
}
