import { useState } from 'react';
import { api } from '../lib/api';

const DEPARTMENTS = ['OPD', 'IPD', 'Laboratory', 'Radiology', 'Pharmacy'];
const PRIORITIES = [
  { key: 'critical', label: 'Critical' },
  { key: 'high', label: 'High' },
  { key: 'medium', label: 'Medium' },
  { key: 'low', label: 'Low' },
];
const VISIT_TYPES = [
  { key: 'new', label: 'New visit' },
  { key: 'followup', label: 'Follow-up' },
  { key: 'procedure', label: 'Procedure' },
];

export default function StartConsultationModal({ open, onClose, onStarted }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [selected, setSelected] = useState(null);
  const [department, setDepartment] = useState(DEPARTMENTS[0]);
  const [priority, setPriority] = useState('medium');
  const [visitType, setVisitType] = useState('new');
  const [room, setRoom] = useState('');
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

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selected) {
      setError('Select a patient first.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await api.startEncounter({
        patient_id: selected.id,
        department,
        encounter_type: 'outpatient',
        priority,
        visit_type: visitType,
        room: room || null,
      });
      onStarted();
      onClose();
      setQuery('');
      setResults([]);
      setSelected(null);
      setPriority('medium');
      setVisitType('new');
      setRoom('');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className='fixed inset-0 z-50 flex items-center justify-center'>
      <div className='absolute inset-0 bg-black/30' onClick={onClose} />
      <div className='relative w-full max-w-md bg-white rounded-lg shadow-xl max-h-[90vh] overflow-y-auto'>
        <div className='px-6 py-4 border-b border-[var(--color-border)]'>
          <h2 className='text-lg font-semibold text-[var(--color-ink)]'>Start Consultation</h2>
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
                      <button
                        key={p.id}
                        type='button'
                        onClick={() => setSelected(p)}
                        className='w-full text-left px-3 py-2 text-sm hover:bg-slate-50 border-b border-[var(--color-border)] last:border-0'
                      >
                        {p.first_name} {p.last_name}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          <div className='grid grid-cols-2 gap-4'>
            <div>
              <label className='block text-sm font-medium text-slate-700 mb-1'>Department</label>
              <select value={department} onChange={(e) => setDepartment(e.target.value)}
                className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]'>
                {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
            <div>
              <label className='block text-sm font-medium text-slate-700 mb-1'>Visit type</label>
              <select value={visitType} onChange={(e) => setVisitType(e.target.value)}
                className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]'>
                {VISIT_TYPES.map((v) => <option key={v.key} value={v.key}>{v.label}</option>)}
              </select>
            </div>
          </div>

          <div className='grid grid-cols-2 gap-4'>
            <div>
              <label className='block text-sm font-medium text-slate-700 mb-1'>Triage priority</label>
              <select value={priority} onChange={(e) => setPriority(e.target.value)}
                className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]'>
                {PRIORITIES.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
              </select>
            </div>
            <div>
              <label className='block text-sm font-medium text-slate-700 mb-1'>Room / bay (optional)</label>
              <input value={room} onChange={(e) => setRoom(e.target.value)} placeholder='e.g. 103B'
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
              {saving ? 'Starting...' : 'Start consultation'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
