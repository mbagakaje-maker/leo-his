import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import StatusPill from './StatusPill';

const TZ = 'Africa/Dar_es_Salaam';

function formatTime(isoString) {
  const d = new Date(isoString);
  return d.toLocaleDateString('en-GB', { timeZone: TZ, day: '2-digit', month: 'short' }) + ', ' +
    d.toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
}

const STATUS_MAP = { ordered: 'pending', scheduled: 'pending', performed: 'pending', reported: 'active', released: 'active', cancelled: 'critical' };

export default function RadiologyQueue({ refreshKey, onChanged }) {
  const [studies, setStudies] = useState([]);
  const [patients, setPatients] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [reportingId, setReportingId] = useState(null);
  const [reportText, setReportText] = useState('');
  const [criticalFinding, setCriticalFinding] = useState(false);

  const load = () => {
    setLoading(true);
    Promise.all([api.listRadiologyRequests(), api.listPatients('')])
      .then(([allStudies, pats]) => {
        const patientMap = {};
        pats.forEach((p) => { patientMap[p.id] = p; });
        setPatients(patientMap);
        setStudies(allStudies.filter((s) => s.status !== 'released' && s.status !== 'cancelled'));
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(load, [refreshKey]);

  const handleSchedule = async (id) => {
    setBusyId(id);
    setError('');
    try {
      await api.scheduleRadiologyStudy(id);
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const handlePerform = async (id) => {
    setBusyId(id);
    setError('');
    try {
      await api.performRadiologyStudy(id);
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const startReporting = (id) => {
    setReportingId(id);
    setReportText('');
    setCriticalFinding(false);
  };

  const submitReport = async (id) => {
    setBusyId(id);
    setError('');
    try {
      await api.enterRadiologyReport(id, { report_text: reportText, critical_finding: criticalFinding });
      setReportingId(null);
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
      await api.releaseRadiologyReport(id);
      load();
      if (onChanged) onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  if (loading) return <p className='text-sm text-slate-500 mt-6'>Loading radiology queue...</p>;

  if (studies.length === 0) {
    return (
      <div className='mt-6 border border-dashed border-[var(--color-border)] rounded-lg p-10 text-center'>
        <p className='text-sm text-slate-500'>No pending imaging requests.</p>
      </div>
    );
  }

  return (
    <div className='mt-6'>
      {error && <p className='text-sm text-[var(--color-status-critical)] mb-3'>{error}</p>}
      <div className='space-y-3'>
        {studies.map((s) => {
          const patient = patients[s.patient_id];
          const isBusy = busyId === s.id;
          return (
            <div key={s.id} className='bg-white border border-[var(--color-border)] rounded-lg overflow-hidden'>
              <div className='flex items-center justify-between px-4 py-3'>
                <div>
                  <p className='text-sm font-medium text-[var(--color-ink)]'>
                    {patient ? patient.first_name + ' ' + patient.last_name : 'Unknown'}
                  </p>
                  <p className='text-xs text-slate-500'>{s.study_type} &middot; Ordered {formatTime(s.created_at)}</p>
                  {s.clinical_indication && <p className='text-xs text-slate-400'>Indication: {s.clinical_indication}</p>}
                  {s.status === 'reported' && (
                    <p className='text-xs mt-1'>
                      <span className={'font-medium ' + (s.critical_finding ? 'text-[var(--color-status-critical)]' : 'text-slate-600')}>
                        Report: {s.report_text}
                      </span>
                      {s.critical_finding && <span className='text-[var(--color-status-critical)] font-semibold'> &middot; CRITICAL FINDING</span>}
                    </p>
                  )}
                </div>
                <div className='flex items-center gap-3'>
                  <StatusPill status={STATUS_MAP[s.status]}>{s.status}</StatusPill>
                  {s.status === 'ordered' && (
                    <button onClick={() => handleSchedule(s.id)} disabled={isBusy}
                      className='text-xs font-medium text-[var(--color-primary)] hover:underline disabled:opacity-50'>
                      {isBusy ? 'Scheduling...' : 'Schedule'}
                    </button>
                  )}
                  {s.status === 'scheduled' && (
                    <button onClick={() => handlePerform(s.id)} disabled={isBusy}
                      className='text-xs font-medium text-[var(--color-primary)] hover:underline disabled:opacity-50'>
                      {isBusy ? 'Marking...' : 'Mark performed'}
                    </button>
                  )}
                  {s.status === 'performed' && reportingId !== s.id && (
                    <button onClick={() => startReporting(s.id)}
                      className='text-xs font-medium text-[var(--color-primary)] hover:underline'>
                      Enter report
                    </button>
                  )}
                  {s.status === 'reported' && (
                    <button onClick={() => handleRelease(s.id)} disabled={isBusy}
                      className='text-xs font-medium text-[var(--color-status-active)] hover:underline disabled:opacity-50'>
                      {isBusy ? 'Releasing...' : 'Release report'}
                    </button>
                  )}
                </div>
              </div>

              {reportingId === s.id && (
                <div className='px-4 py-3 border-t border-[var(--color-border)] bg-slate-50 space-y-2'>
                  <textarea
                    rows={3}
                    value={reportText}
                    onChange={(e) => setReportText(e.target.value)}
                    placeholder='Radiology findings and impression...'
                    className='w-full px-2 py-1.5 text-xs border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] resize-none'
                  />
                  <div className='flex items-center gap-3'>
                    <label className='flex items-center gap-1.5 text-xs text-[var(--color-status-critical)]'>
                      <input type='checkbox' checked={criticalFinding} onChange={(e) => setCriticalFinding(e.target.checked)} />
                      Critical finding &mdash; requires urgent physician notification
                    </label>
                    <button onClick={() => setReportingId(null)} className='text-xs text-slate-500 hover:underline ml-auto'>
                      Cancel
                    </button>
                    <button onClick={() => submitReport(s.id)} disabled={busyId === s.id || !reportText.trim()}
                      className='px-3 py-1.5 text-xs font-medium text-white bg-[var(--color-primary)] rounded-md hover:bg-[var(--color-primary-hover)] disabled:opacity-50'>
                      {busyId === s.id ? 'Saving...' : 'Save report'}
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
