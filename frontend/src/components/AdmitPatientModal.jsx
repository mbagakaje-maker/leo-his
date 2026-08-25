import { useState, useEffect } from 'react';
import { api } from '../lib/api';

export default function AdmitPatientModal({ open, onClose, onAdmitted }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [selected, setSelected] = useState(null);
  const [wards, setWards] = useState([]);
  const [beds, setBeds] = useState([]);
  const [wardId, setWardId] = useState('');
  const [bedId, setBedId] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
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

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selected) {
      setError('Select a patient first.');
      return;
    }
    if (!bedId) {
      setError('Select an available bed.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await api.admitPatient({ patient_id: selected.id, ward_id: wardId, bed_id: bedId, diagnosis });
      onAdmitted();
      onClose();
      setQuery('');
      setResults([]);
      setSelected(null);
      setWardId('');
      setBedId('');
      setDiagnosis('');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className='fixed inset-0 z-50 flex items-center justify-center'>
      <div className='absolute inset-0 bg-black/30' onClick={onClose} />
      <div className='relative w-full max-w-md bg-white rounded-lg shadow-xl'>
        <div className='px-6 py-4 border-b border-[var(--color-border)]'>
          <h2 className='text-lg font-semibold text-[var(--color-ink)]'>Admit Patient</h2>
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

          <div>
            <label className='block text-sm font-medium text-slate-700 mb-1'>Admission diagnosis</label>
            <input required value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} placeholder='e.g. Severe malaria with dehydration'
              className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]' />
          </div>

          <div className='grid grid-cols-2 gap-4'>
            <div>
              <label className='block text-sm font-medium text-slate-700 mb-1'>Ward</label>
              <select required value={wardId} onChange={(e) => setWardId(e.target.value)}
                className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]'>
                <option value=''>Select ward</option>
                {wards.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
            </div>
            <div>
              <label className='block text-sm font-medium text-slate-700 mb-1'>Bed</label>
              <select required value={bedId} onChange={(e) => setBedId(e.target.value)} disabled={!wardId}
                className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] disabled:bg-slate-50'>
                <option value=''>{wardId ? (beds.length ? 'Select bed' : 'No beds available') : 'Select ward first'}</option>
                {beds.map((b) => <option key={b.id} value={b.id}>{b.bed_number}</option>)}
              </select>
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
              {saving ? 'Admitting...' : 'Admit patient'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
