import { useState } from 'react';
import { api } from '../lib/api';
import VitalsPanel from './VitalsPanel';
import PatientHistorySidebar from './PatientHistorySidebar';

export default function ConsultationModal({ encounter, patient, onClose, onCompleted }) {
  const [subjective, setSubjective] = useState('');
  const [objectiveNotes, setObjectiveNotes] = useState('');
  const [assessment, setAssessment] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [diagnosisCode, setDiagnosisCode] = useState('');
  const [plan, setPlan] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  if (!encounter) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await api.closeEncounter(encounter.id, {
        subjective,
        objective_notes: objectiveNotes,
        assessment,
        diagnosis,
        diagnosis_code: diagnosisCode || null,
        plan,
        status: 'finished',
      });
      onCompleted();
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
      <div className='relative w-full max-w-4xl bg-white rounded-lg shadow-xl max-h-[92vh] overflow-hidden flex'>
        <PatientHistorySidebar patientId={encounter.patient_id} currentEncounterId={encounter.id} />

        <div className='flex-1 overflow-y-auto'>
          <div className='px-6 py-4 border-b border-[var(--color-border)] sticky top-0 bg-white z-10'>
            <h2 className='text-lg font-semibold text-[var(--color-ink)]'>Consultation</h2>
            <p className='text-sm text-slate-500 mt-0.5'>{patient?.first_name} {patient?.last_name} &middot; {encounter.department}</p>
          </div>

          <form onSubmit={handleSubmit} className='p-6 space-y-5'>
            <VitalsPanel patientId={encounter.patient_id} encounterId={encounter.id} />

            <div>
              <label className='block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1'>
                Subjective &mdash; patient's reported symptoms
              </label>
              <textarea
                rows={3}
                value={subjective}
                onChange={(e) => setSubjective(e.target.value)}
                placeholder="Patient reports... (in their own words / history of presenting complaint)"
                className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] resize-none'
              />
            </div>

            <div>
              <label className='block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1'>
                Objective &mdash; examination findings
              </label>
              <textarea
                rows={3}
                value={objectiveNotes}
                onChange={(e) => setObjectiveNotes(e.target.value)}
                placeholder='Physical exam findings beyond vitals recorded above...'
                className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] resize-none'
              />
            </div>

            <div>
              <label className='block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1'>
                Assessment &mdash; clinical interpretation
              </label>
              <textarea
                rows={2}
                value={assessment}
                onChange={(e) => setAssessment(e.target.value)}
                placeholder='Clinical reasoning, differential diagnoses considered...'
                className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] resize-none'
              />
            </div>

            <div className='grid grid-cols-3 gap-3'>
              <div className='col-span-2'>
                <label className='block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1'>Diagnosis</label>
                <input
                  required
                  value={diagnosis}
                  onChange={(e) => setDiagnosis(e.target.value)}
                  placeholder='e.g. Acute upper respiratory infection'
                  className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]'
                />
              </div>
              <div>
                <label className='block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1'>ICD-10 code</label>
                <input
                  value={diagnosisCode}
                  onChange={(e) => setDiagnosisCode(e.target.value)}
                  placeholder='e.g. J06.9'
                  className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] font-mono'
                />
              </div>
            </div>

            <div>
              <label className='block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1'>
                Plan &mdash; treatment, referrals, follow-up
              </label>
              <textarea
                rows={3}
                value={plan}
                onChange={(e) => setPlan(e.target.value)}
                placeholder='Prescriptions, lab orders, referrals, follow-up instructions...'
                className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] resize-none'
              />
            </div>

            {error && <p className='text-sm text-[var(--color-status-critical)]'>{error}</p>}

            <div className='flex gap-3 pt-2 sticky bottom-0 bg-white pb-1'>
              <button type='button' onClick={onClose}
                className='flex-1 py-2 text-sm font-medium text-slate-700 border border-[var(--color-border)] rounded-md hover:bg-slate-50'>
                Cancel
              </button>
              <button type='submit' disabled={saving}
                className='flex-1 py-2 text-sm font-medium text-white bg-[var(--color-primary)] rounded-md hover:bg-[var(--color-primary-hover)] disabled:opacity-50'>
                {saving ? 'Saving...' : 'Complete consultation'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
