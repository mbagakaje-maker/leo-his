import { useState } from 'react';
import { supplyApi } from '../lib/supplyApi';
import { inputClass, smallInput, primaryBtn, ghostBtn } from '../lib/supplyUtils';
import SupplyModal from './SupplyModal';

export default function ReceiveGoodsModal({ po, onClose, onReceived }) {
  const [lines, setLines] = useState(
    po.items
      .filter((l) => Number(l.quantity_ordered) - Number(l.quantity_received) > 0)
      .map((l) => ({
        item_id: l.item_id,
        item_name: l.item_name,
        outstanding: Number(l.quantity_ordered) - Number(l.quantity_received),
        batch_number: '',
        expiry_date: '',
        quantity_accepted: Number(l.quantity_ordered) - Number(l.quantity_received),
        quantity_rejected: 0,
        rejection_reason: '',
        unit_cost: l.unit_cost,
      }))
  );
  const [deliveryNote, setDeliveryNote] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const update = (index, field, value) => {
    const next = [...lines];
    next[index] = { ...next[index], [field]: value };
    setLines(next);
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const result = await supplyApi.receivePo(po.id, {
        delivery_note_number: deliveryNote || null,
        notes: notes || null,
        lines: lines.map((l) => ({
          item_id: l.item_id,
          batch_number: l.batch_number || null,
          expiry_date: l.expiry_date || null,
          quantity_accepted: Number(l.quantity_accepted) || 0,
          quantity_rejected: Number(l.quantity_rejected) || 0,
          rejection_reason: l.rejection_reason || null,
          unit_cost: Number(l.unit_cost) || 0,
        })),
      });
      onReceived(result);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <SupplyModal title={'Receive goods: ' + po.po_number} subtitle='Check each delivered line. Accepted units go into stock as a new batch.' onClose={onClose} width='max-w-3xl'>
      <form onSubmit={submit} className='space-y-4'>
        <div className='grid grid-cols-2 gap-4'>
          <div>
            <label className='block text-sm font-medium text-slate-700 mb-1'>Supplier delivery note no.</label>
            <input value={deliveryNote} onChange={(e) => setDeliveryNote(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label className='block text-sm font-medium text-slate-700 mb-1'>Notes</label>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} className={inputClass} />
          </div>
        </div>

        <div className='space-y-3'>
          {lines.map((l, i) => (
            <div key={l.item_id} className='border border-[var(--color-border)] rounded-md p-3 bg-slate-50'>
              <p className='text-sm font-medium text-[var(--color-ink)] mb-2'>{l.item_name} <span className='text-xs text-slate-400'>(outstanding {l.outstanding})</span></p>
              <div className='grid grid-cols-12 gap-2'>
                <input value={l.batch_number} onChange={(e) => update(i, 'batch_number', e.target.value)} placeholder='Batch no.' className={smallInput + ' col-span-3'} />
                <input type='date' value={l.expiry_date} onChange={(e) => update(i, 'expiry_date', e.target.value)} className={smallInput + ' col-span-3'} />
                <input type='number' min='0' value={l.quantity_accepted} onChange={(e) => update(i, 'quantity_accepted', e.target.value)} placeholder='Accepted' className={smallInput + ' col-span-2'} />
                <input type='number' min='0' value={l.quantity_rejected} onChange={(e) => update(i, 'quantity_rejected', e.target.value)} placeholder='Rejected' className={smallInput + ' col-span-2'} />
                <input type='number' min='0' step='0.01' value={l.unit_cost} onChange={(e) => update(i, 'unit_cost', e.target.value)} placeholder='Unit cost' className={smallInput + ' col-span-2'} />
              </div>
              {Number(l.quantity_rejected) > 0 && (
                <input value={l.rejection_reason} onChange={(e) => update(i, 'rejection_reason', e.target.value)} placeholder='Reason for rejected units (damaged, wrong item, short expiry...)' className={smallInput + ' w-full mt-2'} />
              )}
            </div>
          ))}
        </div>
        <p className='text-xs text-slate-400'>Columns: batch number, expiry date, accepted, rejected, unit cost. Medication lines need an expiry date.</p>

        {error && <p className='text-sm text-[var(--color-status-critical)]'>{error}</p>}
        <div className='flex gap-3 pt-2'>
          <button type='button' onClick={onClose} className={ghostBtn + ' flex-1'}>Cancel</button>
          <button type='submit' disabled={saving} className={primaryBtn + ' flex-1'}>{saving ? 'Posting...' : 'Post goods receipt'}</button>
        </div>
      </form>
    </SupplyModal>
  );
}
