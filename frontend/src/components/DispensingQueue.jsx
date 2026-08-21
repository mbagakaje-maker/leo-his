import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import StatusPill from './StatusPill';

const TZ = 'Africa/Dar_es_Salaam';

function formatTime(isoString) {
  const d = new Date(isoString);
  return d.toLocaleDateString('en-GB', { timeZone: TZ, day: '2-digit', month: 'short' }) + ', ' +
    d.toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
}

const STATUS_MAP = { active: 'pending', verified: 'active', dispensed: 'active', cancelled: 'critical' };

export default function DispensingQueue({ refreshKey, onChanged }) {
  const [meds, setMeds] = useState([]);
  const [patients, setPatients] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [safetyChecks, setSafetyChecks] = useState({});
  const [expandedId, setExpandedId] = useState(null);

  const load = () => {
    setLoading(true);
    Promise.all([api.listMedications(), api.listPatients('')])
      .then(([allMeds, pats]) => {
        const patientMap = {};
        pats.forEach((p) => { patientMap[p.id] = p; });
        setPatients(patientMap);
        setMeds(allMeds.filter((m) => m.status === 'active' || m.status === 'verified'));
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(load, [refreshKey]);

  const runSafetyCheck = async (id) => {
    if (safetyChecks[id]) {
      setExpandedId(expandedId === id ? null : id);
      return;
    }
    try {
      const result = await api.safetyCheckMedication(id);
      setSafetyChecks((prev) => ({ ...prev, [id]: result }));
      setExpandedId(id);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleVerify = async (id) => {
    setBusyId(id);
    setError('');
    try {
      await api.verifyMedication(id);
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleDispense = async (id) => {
    setBusyId(id);
    setError('');
    try {
      await api.dispenseMedication(id);
      load();
      if (onChanged) onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  if (loading) return <p className='text-sm text-slate-500 mt-6'>Loading prescriptions...</p>;

  if (meds.length === 0) {
    return (
      <div className='mt-6 border border-dashed border-[var(--color-border)] rounded-lg p-10 text-center'>
        <p className='text-sm text-slate-500'>No pending prescriptions to dispense.</p>
      </div>
    );
  }

  return (
    <div className='mt-6'>
      {error && <p className='text-sm text-[var(--color-status-critical)] mb-3'>{error}</p>}
      <div className='space-y-3'>
        {meds.map((m) => {
          const patient = patients[m.patient_id];
          const isBusy = busyId === m.id;
          const check = safetyChecks[m.id];
          const isExpanded = expandedId === m.id;
          const hasWarnings = check && check.warnings.length > 0;

          return (
            <div key={m.id} className='bg-white border border-[var(--color-border)] rounded-lg overflow-hidden'>
              <div className='flex items-center justify-between px-4 py-3'>
                <div>
                  <p className='text-sm font-medium text-[var(--color-ink)]'>
                    {patient ? patient.first_name + ' ' + patient.last_name : 'Unknown'}
                  </p>
                  <p className='text-xs text-slate-500'>
                    {m.medication_name} {m.dosage && '— ' + m.dosage} {m.frequency && ', ' + m.frequency} &middot; Qty {m.quantity} &middot; {formatTime(m.prescribed_at)}
                  </p>
                </div>
                <div className='flex items-center gap-3'>
                  <StatusPill status={STATUS_MAP[m.status]}>{m.status}</StatusPill>
                  <button onClick={() => runSafetyCheck(m.id)} className='text-xs font-medium text-slate-500 hover:underline'>
                    {isExpanded ? 'Hide check' : 'Safety check'}
                  </button>
                  {m.status === 'active' && (
                    <button onClick={() => handleVerify(m.id)} disabled={isBusy}
                      className='text-xs font-medium text-[var(--color-primary)] hover:underline disabled:opacity-50'>
                      {isBusy ? 'Verifying...' : 'Verify'}
                    </button>
                  )}
                  {m.status === 'verified' && (
                    <button onClick={() => handleDispense(m.id)} disabled={isBusy}
                      className='text-xs font-medium text-[var(--color-status-active)] hover:underline disabled:opacity-50'>
                      {isBusy ? 'Dispensing...' : 'Dispense'}
                    </button>
                  )}
                </div>
              </div>

              {isExpanded && check && (
                <div className='px-4 py-3 border-t border-[var(--color-border)] bg-slate-50'>
                  <div className='grid grid-cols-2 gap-3 text-xs text-slate-600 mb-2'>
                    <p><span className='font-medium'>Patient allergies:</span> {check.patient_allergies || 'None documented'}</p>
                    <p><span className='font-medium'>Drug class:</span> {check.drug_class || 'Not in formulary'}</p>
                    <p><span className='font-medium'>Controlled substance:</span> {check.is_controlled}</p>
                    <p><span className='font-medium'>Stock available:</span> {check.stock_available ?? 'Not tracked'}</p>
                  </div>
                  {hasWarnings ? (
                    <div className='space-y-1'>
                      {check.warnings.map((w, i) => (
                        <p key={i} className='text-xs text-[var(--color-status-critical)] bg-[var(--color-status-critical-bg)] rounded px-2 py-1.5'>
                          &#9888; {w}
                        </p>
                      ))}
                    </div>
                  ) : (
                    <p className='text-xs text-[var(--color-status-active)]'>No safety concerns identified.</p>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
