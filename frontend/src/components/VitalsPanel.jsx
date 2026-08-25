import { useState } from 'react';
import { api } from '../lib/api';

const VITAL_FIELDS = [
  { code: '8480-6', label: 'Systolic BP', unit: 'mmHg', min: 90, max: 140 },
  { code: '8462-4', label: 'Diastolic BP', unit: 'mmHg', min: 60, max: 90 },
  { code: '8867-4', label: 'Heart rate', unit: 'bpm', min: 60, max: 100 },
  { code: '9279-1', label: 'Respiratory rate', unit: '/min', min: 12, max: 20 },
  { code: '8310-5', label: 'Temperature', unit: '\u00b0C', min: 36.1, max: 37.5 },
  { code: '59408-5', label: 'Oxygen saturation', unit: '%', min: 95, max: 100 },
];

export default function VitalsPanel({ patientId, encounterId, admissionId, onSaved }) {
  const [values, setValues] = useState({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  const update = (code) => (e) => setValues({ ...values, [code]: e.target.value });

  const handleSave = async () => {
    setError('');
    setSaving(true);
    try {
      const entries = VITAL_FIELDS.filter((f) => values[f.code]);
      for (const field of entries) {
        const num = parseFloat(values[field.code]);
        const abnormal = num < field.min || num > field.max;
        await api.recordObservation({
          patient_id: patientId,
          encounter_id: encounterId || null,
          admission_id: admissionId || null,
          code: field.code,
          value: values[field.code],
          unit: field.unit,
          reference_range: field.min + '-' + field.max,
          abnormal,
        });
      }
      setSaved(true);
      if (onSaved) onSaved();
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className='border border-[var(--color-border)] rounded-md p-4'>
      <p className='text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3'>Vital Signs</p>
      <div className='grid grid-cols-3 gap-3'>
        {VITAL_FIELDS.map((f) => (
          <div key={f.code}>
            <label className='block text-xs text-slate-600 mb-1'>{f.label} ({f.unit})</label>
            <input
              type='number'
              step='0.1'
              value={values[f.code] || ''}
              onChange={update(f.code)}
              className='w-full px-2 py-1.5 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]'
            />
          </div>
        ))}
      </div>
      {error && <p className='text-xs text-[var(--color-status-critical)] mt-2'>{error}</p>}
      <button
        type='button'
        onClick={handleSave}
        disabled={saving}
        className='mt-3 px-3 py-1.5 text-xs font-medium text-[var(--color-primary)] border border-[var(--color-primary)] rounded-md hover:bg-blue-50 disabled:opacity-50'
      >
        {saving ? 'Saving...' : saved ? 'Saved!' : 'Save vitals'}
      </button>
    </div>
  );
}
