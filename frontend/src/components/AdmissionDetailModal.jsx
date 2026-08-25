import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import VitalsPanel from './VitalsPanel';
import OrdersPanel from './OrdersPanel';
import PrescriptionsPanel from './PrescriptionsPanel';
import TransferBedModal from './TransferBedModal';

export default function AdmissionDetailModal({ admission, patient, onClose, onDischarged, onTransferred }) {
  const [rounds, setRounds] = useState([]);
  const [roundNote, setRoundNote] = useState('');
  const [savingRound, setSavingRound] = useState(false);
  const [showDischarge, setShowDischarge] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [dischargeSummary, setDischargeSummary] = useState('');
  const [dischargeMeds, setDischargeMeds] = useState('');
  const [followUp, setFollowUp] = useState('');
  const [savingDischarge, setSavingDischarge] = useState(false);
  const [error, setError] = useState('');

  const loadRounds = () => {
    if (!admission) return;
    api.listWardRounds(admission.id).then(setRounds).catch(() => {});
  };

  useEffect(loadRounds, [admission]);

  if (!admission) return null;

  const handleAddRound = async () => {
    if (!roundNote.trim()) return;
    setSavingRound(true);
    setError('');
    try {
      await api.addWardRound({ admission_id: admission.id, notes: roundNote });
      setRoundNote('');
      loadRounds();
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingRound(false);
    }
  };

  const handleDischarge = async (e) => {
    e.preventDefault();
    setError('');
    setSavingDischarge(true);
    try {
      await api.dischargePatient(admission.id, {
        discharge_summary: dischargeSummary,
        discharge_medications: dischargeMeds || null,
        follow_up_instructions: followUp || null,
      });
      onDischarged();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingDischarge(false);
    }
  };

  return (
    <div className='fixed inset-0 z-50 flex items-center justify-center p-4'>
      <div className='absolute inset-0 bg-black/30' onClick={onClose} />
      <div className='relative w-full max-w-2xl bg-white rounded-lg shadow-xl max-h-[92vh] overflow-y-auto'>
        <div className='px-6 py-4 border-b border-[var(--color-border)] sticky top-0 bg-white z-10 flex items-center justify-between'>
          <div>
            <h2 className='text-lg font-semibold text-[var(--color-ink)]'>
              {patient?.first_name} {patient?.last_name}
            </h2>
            <p className='text-sm text-slate-500 mt-0.5'>{admission.diagnosis}</p>
          </div>
          {!showDischarge && (
            <button type='button' onClick={() => setTransferOpen(true)}
              className='text-xs font-medium text-[var(--color-primary)] border border-[var(--color-primary)] rounded-md px-3 py-1.5 hover:bg-blue-50'>
              Transfer bed
            </button>
          )}
        </div>

        <div className='p-6 space-y-6'>
          {!showDischarge ? (
            <>
              <VitalsPanel patientId={admission.patient_id} admissionId={admission.id} />

              <OrdersPanel patientId={admission.patient_id} admissionId={admission.id} />

              <PrescriptionsPanel patientId={admission.patient_id} admissionId={admission.id} />

              <section>
                <p className='text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3'>Daily Rounds &amp; Notes</p>

                {rounds.length > 0 && (
                  <div className='space-y-2 mb-3'>
                    {rounds.map((r) => (
                      <div key={r.id} className='bg-slate-50 border border-[var(--color-border)] rounded-md p-3'>
                        <p className='text-xs text-slate-400 mb-1'>{new Date(r.created_at).toLocaleString()}</p>
                        <p className='text-sm text-slate-700'>{r.notes}</p>
                      </div>
                    ))}
                  </div>
                )}

                <textarea
                  rows={3}
                  value={roundNote}
                  onChange={(e) => setRoundNote(e.target.value)}
                  placeholder='Round observations, treatment response, plan for the day...'
                  className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] resize-none'
                />
                <button
                  type='button'
                  onClick={handleAddRound}
                  disabled={savingRound}
                  className='mt-2 px-3 py-1.5 text-xs font-medium text-white bg-[var(--color-primary)] rounded-md hover:bg-[var(--color-primary-hover)] disabled:opacity-50'
                >
                  {savingRound ? 'Saving...' : 'Add round note'}
                </button>
              </section>

              {error && <p className='text-sm text-[var(--color-status-critical)]'>{error}</p>}

              <div className='flex gap-3 pt-2 border-t border-[var(--color-border)]'>
                <button type='button' onClick={onClose}
                  className='flex-1 py-2 text-sm font-medium text-slate-700 border border-[var(--color-border)] rounded-md hover:bg-slate-50'>
                  Close
                </button>
                <button type='button' onClick={() => setShowDischarge(true)}
                  className='flex-1 py-2 text-sm font-medium text-white bg-[var(--color-status-active)] rounded-md hover:opacity-90'>
                  Discharge patient
                </button>
              </div>
            </>
          ) : (
            <form onSubmit={handleDischarge} className='space-y-4'>
              <p className='text-xs font-semibold text-slate-500 uppercase tracking-wide'>Discharge Summary</p>

              <div>
                <label className='block text-sm font-medium text-slate-700 mb-1'>Summary of stay &amp; treatment</label>
                <textarea
                  required
                  rows={4}
                  value={dischargeSummary}
                  onChange={(e) => setDischargeSummary(e.target.value)}
                  placeholder='Reason for admission, course of treatment, response, condition at discharge...'
                  className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] resize-none'
                />
              </div>

              <div>
                <label className='block text-sm font-medium text-slate-700 mb-1'>Discharge medications</label>
                <textarea
                  rows={2}
                  value={dischargeMeds}
                  onChange={(e) => setDischargeMeds(e.target.value)}
                  placeholder='Medications to continue at home, with dosage and duration...'
                  className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] resize-none'
                />
              </div>

              <div>
                <label className='block text-sm font-medium text-slate-700 mb-1'>Follow-up instructions</label>
                <textarea
                  rows={2}
                  value={followUp}
                  onChange={(e) => setFollowUp(e.target.value)}
                  placeholder='Follow-up appointment, warning signs to watch for, activity restrictions...'
                  className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] resize-none'
                />
              </div>

              {error && <p className='text-sm text-[var(--color-status-critical)]'>{error}</p>}

              <div className='flex gap-3 pt-2'>
                <button type='button' onClick={() => setShowDischarge(false)}
                  className='flex-1 py-2 text-sm font-medium text-slate-700 border border-[var(--color-border)] rounded-md hover:bg-slate-50'>
                  Back
                </button>
                <button type='submit' disabled={savingDischarge}
                  className='flex-1 py-2 text-sm font-medium text-white bg-[var(--color-status-active)] rounded-md hover:opacity-90 disabled:opacity-50'>
                  {savingDischarge ? 'Discharging...' : 'Confirm discharge'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      <TransferBedModal
        admission={admission}
        open={transferOpen}
        onClose={() => setTransferOpen(false)}
        onTransferred={() => { onTransferred(); loadRounds(); }}
      />
    </div>
  );
}
