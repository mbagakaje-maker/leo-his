import { useState, useEffect } from 'react';
import { api } from '../lib/api';

export default function TransferBedModal({ admission, open, onClose, onTransferred }) {
  const [wards, setWards] = useState([]);
  const [beds, setBeds] = useState([]);
  const [wardId, setWardId] = useState('');
  const [bedId, setBedId] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    api.listWards().then(setWards).catch(() => {});
  }, [open]);

  useEffect(() => {
    if (!wardId) {
      setBeds([]);
      setBedId('');
      return;
    }
    api.listBeds('ward_id=' + wardId + '&status=available').then(setBeds).catch(() => {});
  }, [wardId]);

  if (!open || !admission) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!bedId) {
      setError('Select an available bed.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await api.transferPatient(admission.id, { new_ward_id: wardId, new_bed_id: bedId, reason: reason || null });
      onTransferred();
      onClose();
      setWardId('');
      setBedId('');
      setReason('');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className='fixed inset-0 z-[60] flex items-center justify-center'>
      <div className='absolute inset-0 bg-black/30' onClick={onClose} />
      <div className='relative w-full max-w-sm bg-white rounded-lg shadow-xl'>
        <div className='px-6 py-4 border-b border-[var(--color-border)]'>
          <h2 className='text-lg font-semibold text-[var(--color-ink)]'>Transfer Patient</h2>
        </div>
        <form onSubmit={handleSubmit} className='p-6 space-y-4'>
          <div className='grid grid-cols-2 gap-4'>
            <div>
              <label className='block text-sm font-medium text-slate-700 mb-1'>New ward</label>
              <select required value={wardId} onChange={(e) => setWardId(e.target.value)}
                className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]'>
                <option value=''>Select ward</option>
                {wards.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
            </div>
            <div>
              <label className='block text-sm font-medium text-slate-700 mb-1'>New bed</label>
              <select required value={bedId} onChange={(e) => setBedId(e.target.value)} disabled={!wardId}
                className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] disabled:bg-slate-50'>
                <option value=''>{wardId ? (beds.length ? 'Select bed' : 'No beds available') : 'Select ward first'}</option>
                {beds.map((b) => <option key={b.id} value={b.id}>{b.bed_number}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className='block text-sm font-medium text-slate-700 mb-1'>Reason for transfer</label>
            <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder='e.g. Deteriorating condition, requires ICU'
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
              {saving ? 'Transferring...' : 'Confirm transfer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
