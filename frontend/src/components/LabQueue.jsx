import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import StatusPill from './StatusPill';

const TZ = 'Africa/Dar_es_Salaam';

function formatTime(isoString) {
  const d = new Date(isoString);
  return d.toLocaleDateString('en-GB', { timeZone: TZ, day: '2-digit', month: 'short' }) + ', ' +
    d.toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
}

const STATUS_MAP = { ordered: 'pending', collected: 'pending', resulted: 'active', released: 'active', cancelled: 'critical' };

export default function LabQueue({ refreshKey, onChanged }) {
  const [labs, setLabs] = useState([]);
  const [patients, setPatients] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [resultingId, setResultingId] = useState(null);
  const [resultValue, setResultValue] = useState('');
  const [resultUnit, setResultUnit] = useState('');
  const [refRange, setRefRange] = useState('');
  const [abnormal, setAbnormal] = useState(false);
  const [critical, setCritical] = useState(false);

  const load = () => {
    setLoading(true);
    Promise.all([api.listLabRequests(), api.listPatients('')])
      .then(([allLabs, pats]) => {
        const patientMap = {};
        pats.forEach((p) => { patientMap[p.id] = p; });
        setPatients(patientMap);
        setLabs(allLabs.filter((l) => l.status !== 'released' && l.status !== 'cancelled'));
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(load, [refreshKey]);

  const handleCollect = async (id) => {
    setBusyId(id);
    setError('');
    try {
      await api.collectLabSample(id);
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const startResulting = (id) => {
    setResultingId(id);
    setResultValue('');
    setResultUnit('');
    setRefRange('');
    setAbnormal(false);
    setCritical(false);
  };

  const submitResult = async (id) => {
    setBusyId(id);
    setError('');
    try {
      await api.enterLabResult(id, {
        result_value: resultValue,
        result_unit: resultUnit || null,
        reference_range: refRange || null,
        abnormal,
        critical,
      });
      setResultingId(null);
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleRelease = async (id) => {
    setBusyId(id);
    setError('');
    try {
      await api.releaseLabResult(id);
      load();
      if (onChanged) onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  if (loading) return <p className='text-sm text-slate-500 mt-6'>Loading lab queue...</p>;

  if (labs.length === 0) {
    return (
      <div className='mt-6 border border-dashed border-[var(--color-border)] rounded-lg p-10 text-center'>
        <p className='text-sm text-slate-500'>No pending lab requests.</p>
      </div>
    );
  }

  return (
    <div className='mt-6'>
      {error && <p className='text-sm text-[var(--color-status-critical)] mb-3'>{error}</p>}
      <div className='space-y-3'>
        {labs.map((l) => {
          const patient = patients[l.patient_id];
          const isBusy = busyId === l.id;
          return (
            <div key={l.id} className='bg-white border border-[var(--color-border)] rounded-lg overflow-hidden'>
              <div className='flex items-center justify-between px-4 py-3'>
                <div>
                  <p className='text-sm font-medium text-[var(--color-ink)]'>
                    {patient ? patient.first_name + ' ' + patient.last_name : 'Unknown'}
                  </p>
                  <p className='text-xs text-slate-500'>{l.test_name} &middot; Ordered {formatTime(l.created_at)}</p>
                  {l.status === 'resulted' && (
                    <p className='text-xs mt-1'>
                      <span className={'font-medium ' + (l.critical ? 'text-[var(--color-status-critical)]' : l.abnormal ? 'text-[var(--color-status-pending)]' : 'text-slate-600')}>
                        Result: {l.result_value} {l.result_unit}
                      </span>
                      {l.reference_range && <span className='text-slate-400'> &middot; Ref: {l.reference_range}</span>}
                      {l.critical && <span className='text-[var(--color-status-critical)] font-semibold'> &middot; CRITICAL</span>}
                    </p>
                  )}
                </div>
                <div className='flex items-center gap-3'>
                  <StatusPill status={STATUS_MAP[l.status]}>{l.status}</StatusPill>
                  {l.status === 'ordered' && (
                    <button onClick={() => handleCollect(l.id)} disabled={isBusy}
                      className='text-xs font-medium text-[var(--color-primary)] hover:underline disabled:opacity-50'>
                      {isBusy ? 'Collecting...' : 'Collect sample'}
                    </button>
                  )}
                  {l.status === 'collected' && resultingId !== l.id && (
                    <button onClick={() => startResulting(l.id)}
                      className='text-xs font-medium text-[var(--color-primary)] hover:underline'>
                      Enter result
                    </button>
                  )}
                  {l.status === 'resulted' && (
                    <button onClick={() => handleRelease(l.id)} disabled={isBusy}
                      className='text-xs font-medium text-[var(--color-status-active)] hover:underline disabled:opacity-50'>
                      {isBusy ? 'Releasing...' : 'Release result'}
                    </button>
                  )}
                </div>
              </div>

              {resultingId === l.id && (
                <div className='px-4 py-3 border-t border-[var(--color-border)] bg-slate-50 space-y-2'>
                  <div className='grid grid-cols-3 gap-2'>
                    <input value={resultValue} onChange={(e) => setResultValue(e.target.value)} placeholder='Result value'
                      className='px-2 py-1.5 text-xs border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]' />
                    <input value={resultUnit} onChange={(e) => setResultUnit(e.target.value)} placeholder='Unit'
                      className='px-2 py-1.5 text-xs border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]' />
                    <input value={refRange} onChange={(e) => setRefRange(e.target.value)} placeholder='Reference range'
                      className='px-2 py-1.5 text-xs border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]' />
                  </div>
                  <div className='flex items-center gap-4'>
                    <label className='flex items-center gap-1.5 text-xs text-slate-600'>
                      <input type='checkbox' checked={abnormal} onChange={(e) => setAbnormal(e.target.checked)} />
                      Abnormal
                    </label>
                    <label className='flex items-center gap-1.5 text-xs text-[var(--color-status-critical)]'>
                      <input type='checkbox' checked={critical} onChange={(e) => setCritical(e.target.checked)} />
                      Critical value
                    </label>
                    <button onClick={() => setResultingId(null)} className='text-xs text-slate-500 hover:underline ml-auto'>
                      Cancel
                    </button>
                    <button onClick={() => submitResult(l.id)} disabled={isBusy || !resultValue.trim()}
                      className='px-3 py-1.5 text-xs font-medium text-white bg-[var(--color-primary)] rounded-md hover:bg-[var(--color-primary-hover)] disabled:opacity-50'>
                      {isBusy ? 'Saving...' : 'Save result'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
