import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import StatusPill from './StatusPill';

const TZ = 'Africa/Dar_es_Salaam';

function formatDate(dateStr) {
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-GB', { timeZone: TZ, day: '2-digit', month: 'short', year: 'numeric' });
}

function formatTime(timeStr) {
  return timeStr.slice(0, 5);
}

const STATUS_MAP = {
  scheduled: 'pending',
  'checked-in': 'active',
  completed: 'active',
  cancelled: 'critical',
  'no-show': 'critical',
};

export default function AppointmentsList({ refreshKey, onCheckedIn, onChanged }) {
  const [appointments, setAppointments] = useState([]);
  const [patients, setPatients] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [rescheduling, setRescheduling] = useState(null);
  const [newDate, setNewDate] = useState('');
  const [newTime, setNewTime] = useState('');

  const load = () => {
    setLoading(true);
    Promise.all([api.listAppointments(), api.listPatients('')])
      .then(([appts, pats]) => {
        const patientMap = {};
        pats.forEach((p) => { patientMap[p.id] = p; });
        setPatients(patientMap);
        setAppointments(appts);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(load, [refreshKey]);

  const runAction = async (id, action) => {
    setBusyId(id);
    setError('');
    try {
      await action();
      load();
      if (onChanged) onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleCheckIn = (id) => runAction(id, () => api.checkInAppointment(id).then(() => onCheckedIn && onCheckedIn()));
  const handleCancel = (id) => runAction(id, () => api.cancelAppointment(id));
  const handleNoShow = (id) => runAction(id, () => api.markNoShow(id));

  const startReschedule = (appt) => {
    setRescheduling(appt.id);
    setNewDate(appt.appointment_date);
    setNewTime(appt.appointment_time.slice(0, 5));
  };

  const submitReschedule = (id) => {
    runAction(id, () => api.rescheduleAppointment(id, { appointment_date: newDate, appointment_time: newTime }));
    setRescheduling(null);
  };

  if (loading) return <p className='text-sm text-slate-500 mt-6'>Loading appointments...</p>;
  if (appointments.length === 0) {
    return (
      <div className='mt-6 border border-dashed border-[var(--color-border)] rounded-lg p-10 text-center'>
        <p className='text-sm text-slate-500'>No appointments booked yet.</p>
      </div>
    );
  }

  return (
    <div className='mt-6'>
      {error && <p className='text-sm text-[var(--color-status-critical)] mb-3'>{error}</p>}
      <div className='bg-white border border-[var(--color-border)] rounded-lg overflow-hidden'>
        <table className='w-full text-sm'>
          <thead>
            <tr className='border-b border-[var(--color-border)] bg-slate-50 text-left text-xs font-medium text-slate-500 uppercase tracking-wide'>
              <th className='px-4 py-3'>Patient</th>
              <th className='px-4 py-3'>Department</th>
              <th className='px-4 py-3'>Reason</th>
              <th className='px-4 py-3'>Date &amp; Time</th>
              <th className='px-4 py-3'>Status</th>
              <th className='px-4 py-3'></th>
            </tr>
          </thead>
          <tbody>
            {appointments.map((appt) => {
              const patient = patients[appt.patient_id];
              const isBusy = busyId === appt.id;
              return (
                <tr key={appt.id} className='border-b border-[var(--color-border)] last:border-0 hover:bg-slate-50 align-top'>
                  <td className='px-4 py-3 font-medium text-[var(--color-ink)]'>
                    {patient ? patient.first_name + ' ' + patient.last_name : 'Unknown'}
                  </td>
                  <td className='px-4 py-3 text-slate-600'>{appt.department}</td>
                  <td className='px-4 py-3 text-slate-600'>{appt.reason || '—'}</td>
                  <td className='px-4 py-3 text-slate-600'>
                    {rescheduling === appt.id ? (
                      <div className='flex gap-1 items-center'>
                        <input type='date' value={newDate} onChange={(e) => setNewDate(e.target.value)}
                          className='px-1.5 py-1 text-xs border border-[var(--color-border)] rounded' />
                        <input type='time' value={newTime} onChange={(e) => setNewTime(e.target.value)}
                          className='px-1.5 py-1 text-xs border border-[var(--color-border)] rounded' />
                      </div>
                    ) : (
                      <>{formatDate(appt.appointment_date)} &middot; {formatTime(appt.appointment_time)}</>
                    )}
                  </td>
                  <td className='px-4 py-3'>
                    <StatusPill status={STATUS_MAP[appt.status] || 'pending'}>{appt.status}</StatusPill>
                  </td>
                  <td className='px-4 py-3 text-right'>
                    {appt.status === 'scheduled' && rescheduling !== appt.id && (
                      <div className='flex gap-3 justify-end flex-wrap'>
                        <button onClick={() => handleCheckIn(appt.id)} disabled={isBusy}
                          className='text-xs font-medium text-[var(--color-primary)] hover:underline disabled:opacity-50'>
                          Check in
                        </button>
                        <button onClick={() => startReschedule(appt)} disabled={isBusy}
                          className='text-xs font-medium text-slate-500 hover:underline disabled:opacity-50'>
                          Reschedule
                        </button>
                        <button onClick={() => handleNoShow(appt.id)} disabled={isBusy}
                          className='text-xs font-medium text-[var(--color-status-pending)] hover:underline disabled:opacity-50'>
                          No-show
                        </button>
                        <button onClick={() => handleCancel(appt.id)} disabled={isBusy}
                          className='text-xs font-medium text-[var(--color-status-critical)] hover:underline disabled:opacity-50'>
                          Cancel
                        </button>
                      </div>
                    )}
                    {rescheduling === appt.id && (
                      <div className='flex gap-3 justify-end'>
                        <button onClick={() => setRescheduling(null)} className='text-xs font-medium text-slate-500 hover:underline'>
                          Cancel
                        </button>
                        <button onClick={() => submitReschedule(appt.id)} className='text-xs font-medium text-[var(--color-primary)] hover:underline'>
                          Save
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
