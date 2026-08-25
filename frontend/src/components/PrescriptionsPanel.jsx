import { useEffect, useState } from 'react';
import { api } from '../lib/api';

export default function PrescriptionsPanel({ patientId, encounterId, admissionId }) {
  const [prescriptions, setPrescriptions] = useState([]);
  const [medName, setMedName] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [dosage, setDosage] = useState('');
  const [frequency, setFrequency] = useState('');
  const [route, setRoute] = useState('oral');
  const [quantity, setQuantity] = useState(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = () => {
    const scopeParam = admissionId ? 'admission_id=' + admissionId : 'patient_id=' + patientId;
    api.listMedications(scopeParam).then((all) => {
      setPrescriptions(admissionId ? all : all.filter((m) => m.encounter_id === encounterId));
    }).catch(() => {});
  };

  useEffect(load, [encounterId, admissionId]);

  useEffect(() => {
    if (medName.trim().length < 2) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(() => {
      api.listFormulary(medName).then((results) => {
        setSuggestions(results);
        setShowSuggestions(true);
      }).catch(() => {});
    }, 200);
    return () => clearTimeout(timer);
  }, [medName]);

  const selectSuggestion = (item) => {
    setMedName(item.name);
    setShowSuggestions(false);
  };

  const handleAdd = async () => {
    if (!medName.trim()) return;
    setError('');
    setSaving(true);
    try {
      await api.prescribeMedication({
        patient_id: patientId,
        encounter_id: encounterId || null,
        admission_id: admissionId || null,
        medication_name: medName,
        dosage,
        frequency,
        route,
        quantity: Number(quantity),
      });
      setMedName('');
      setDosage('');
      setFrequency('');
      setQuantity(1);
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className='border border-[var(--color-border)] rounded-md p-4'>
      <p className='text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3'>Prescriptions</p>

      {prescriptions.length > 0 && (
        <div className='space-y-1.5 mb-3'>
          {prescriptions.map((m) => (
            <div key={m.id} className='flex items-center justify-between text-xs bg-slate-50 rounded px-2 py-1.5'>
              <span className='text-slate-700'>
                <span className='font-medium'>{m.medication_name}</span>
                {m.dosage && ' — ' + m.dosage}
                {m.frequency && ', ' + m.frequency}
                {' × ' + m.quantity}
              </span>
              <span className='text-slate-400 capitalize'>{m.status}</span>
            </div>
          ))}
        </div>
      )}

      <div className='grid grid-cols-2 gap-2 mb-2'>
        <div className='relative'>
          <input
            value={medName}
            onChange={(e) => setMedName(e.target.value)}
            onFocus={() => medName.trim().length >= 2 && setShowSuggestions(true)}
            onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
            placeholder='Search formulary...'
            className='w-full px-2 py-1.5 text-xs border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]'
          />
          {showSuggestions && suggestions.length > 0 && (
            <div className='absolute top-full left-0 right-0 mt-1 bg-white border border-[var(--color-border)] rounded-md shadow-lg z-10 max-h-40 overflow-y-auto'>
              {suggestions.map((s) => (
                <button
                  key={s.id}
                  type='button'
                  onMouseDown={() => selectSuggestion(s)}
                  className='w-full text-left px-2 py-1.5 text-xs hover:bg-slate-50 border-b border-[var(--color-border)] last:border-0'
                >
                  <span className='font-medium'>{s.name}</span>
                  {s.drug_class && <span className='text-slate-400'> &middot; {s.drug_class}</span>}
                  {s.is_controlled === 'yes' && <span className='text-[var(--color-status-critical)]'> &middot; controlled</span>}
                </button>
              ))}
            </div>
          )}
        </div>
        <input value={dosage} onChange={(e) => setDosage(e.target.value)} placeholder='Dosage, e.g. 500mg'
          className='px-2 py-1.5 text-xs border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]' />
      </div>
      <div className='grid grid-cols-3 gap-2 mb-2'>
        <input value={frequency} onChange={(e) => setFrequency(e.target.value)} placeholder='Frequency, e.g. TDS'
          className='px-2 py-1.5 text-xs border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]' />
        <select value={route} onChange={(e) => setRoute(e.target.value)}
          className='px-2 py-1.5 text-xs border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]'>
          <option value='oral'>Oral</option>
          <option value='iv'>IV</option>
          <option value='im'>IM</option>
          <option value='topical'>Topical</option>
        </select>
        <input type='number' min='1' value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder='Qty'
          className='px-2 py-1.5 text-xs border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]' />
      </div>
      <button type='button' onClick={handleAdd} disabled={saving}
        className='px-3 py-1.5 text-xs font-medium text-white bg-[var(--color-primary)] rounded-md hover:bg-[var(--color-primary-hover)] disabled:opacity-50'>
        {saving ? 'Adding...' : 'Add prescription'}
      </button>
      {error && <p className='text-xs text-[var(--color-status-critical)] mt-2'>{error}</p>}
    </div>
  );
}
