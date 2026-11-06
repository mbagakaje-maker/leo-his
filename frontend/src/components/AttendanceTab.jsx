import { useEffect, useState } from 'react';
import { hrApi } from '../lib/hrApi';
import { useAuth } from '../context/AuthContext';
import { HR_OPS } from '../lib/hrRoles';
import { smallInput, primaryBtn, ghostBtn, thClass } from '../lib/supplyUtils';

const todayEat = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Dar_es_Salaam' });
const STATUS_LABEL = { present: 'Present', late: 'Late', absent: 'Absent', half_day: 'Half day', leave: 'On leave' };

function Register({ onChanged }) {
  const { role } = useAuth();
  const isHr = HR_OPS.includes(role);
  const [date, setDate] = useState(todayEat());
  const [department, setDepartment] = useState('');
  const [meta, setMeta] = useState(null);
  const [data, setData] = useState(null);
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => { hrApi.meta().then(setMeta).catch(() => {}); }, []);

  const load = () => {
    setError('');
    hrApi.register(date, department).then((d) => {
      setData(d);
      setRows(d.rows.map((r) => ({ ...r, status: r.on_leave ? 'leave' : (r.status || ''), check_in: r.check_in || '', check_out: r.check_out || '', notes: r.notes || '' })));
    }).catch((e) => setError(e.message));
  };
  useEffect(load, [date, department]);

  const update = (i, field, value) => {
    const next = [...rows];
    next[i] = { ...next[i], [field]: value };
    setRows(next);
  };

  const markAll = () => setRows(rows.map((r) => (r.status ? r : { ...r, status: 'present' })));

  const save = async () => {
    const entries = rows.filter((r) => r.status).map((r) => ({
      staff_id: r.staff_id, status: r.status, check_in: r.check_in || null, check_out: r.check_out || null, notes: r.notes || null,
    }));
    if (entries.length === 0) { setError('Mark at least one employee before saving.'); return; }
    setSaving(true);
    setError('');
    try {
      const r = await hrApi.saveRegister({ work_date: date, entries });
      onChanged('Attendance saved for ' + r.saved + ' employee(s).' + (r.auto_late ? ' ' + r.auto_late + ' marked late from the roster.' : '') + (r.corrected ? ' ' + r.corrected + ' correction(s).' : ''));
      load();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className='flex flex-wrap items-center gap-3 mb-4'>
        <input type='date' value={date} max={todayEat()} onChange={(e) => setDate(e.target.value)} className={smallInput} />
        <select value={department} onChange={(e) => setDepartment(e.target.value)} className={smallInput}>
          <option value=''>All departments</option>
          {meta && meta.departments.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
        {data && data.holiday && <span className='text-xs text-[var(--color-status-pending)]'>Public holiday: {data.holiday}</span>}
        {isHr && (
          <span className='ml-auto flex items-center gap-3'>
            <button onClick={markAll} className={ghostBtn}>Mark unmarked as present</button>
            <button onClick={save} disabled={saving} className={primaryBtn}>{saving ? 'Saving...' : 'Save register'}</button>
          </span>
        )}
      </div>
      {error && <p className='text-sm text-[var(--color-status-critical)] mb-3'>{error}</p>}

      {!data ? <p className='text-sm text-slate-500'>Loading register...</p> : rows.length === 0 ? (
        <div className='border border-dashed border-[var(--color-border)] rounded-lg p-10 text-center'>
          <p className='text-sm text-slate-500'>No staff to record for this date.</p>
        </div>
      ) : (
        <div className='bg-white border border-[var(--color-border)] rounded-lg overflow-hidden'>
          <table className='w-full text-sm'>
            <thead>
              <tr className='border-b border-[var(--color-border)] bg-slate-50'>
                <th className={thClass}>Employee</th>
                <th className={thClass}>Rostered</th>
                <th className={thClass}>Status</th>
                <th className={thClass}>In</th>
                <th className={thClass}>Out</th>
                <th className={thClass}>Hours</th>
                <th className={thClass}>Notes</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.staff_id} className='border-b border-[var(--color-border)] last:border-0'>
                  <td className='px-4 py-2'>
                    <p className='font-medium text-[var(--color-ink)]'>{r.name}</p>
                    <p className='text-xs text-slate-400'>{r.job_title} - {r.department}</p>
                  </td>
                  <td className='px-4 py-2 text-xs text-slate-500'>{r.shift_code ? r.shift_code + ' (' + r.shift_start + ')' : '-'}</td>
                  <td className='px-4 py-2'>
                    <select disabled={!isHr || r.on_leave} value={r.status} onChange={(e) => update(i, 'status', e.target.value)} className={smallInput}>
                      <option value=''>-</option>
                      {Object.keys(STATUS_LABEL).filter((k) => k !== 'leave' || r.on_leave).map((k) => <option key={k} value={k}>{STATUS_LABEL[k]}</option>)}
                    </select>
                    {r.on_leave && <span className='block text-xs text-slate-400'>{r.leave_type}</span>}
                  </td>
                  <td className='px-4 py-2'><input type='time' disabled={!isHr || r.on_leave || r.status === 'absent'} value={r.check_in} onChange={(e) => update(i, 'check_in', e.target.value)} className={smallInput} /></td>
                  <td className='px-4 py-2'><input type='time' disabled={!isHr || r.on_leave || r.status === 'absent'} value={r.check_out} onChange={(e) => update(i, 'check_out', e.target.value)} className={smallInput} /></td>
                  <td className='px-4 py-2 text-xs text-slate-500'>{r.hours_worked !== null ? r.hours_worked : '-'}</td>
                  <td className='px-4 py-2'><input disabled={!isHr} value={r.notes} onChange={(e) => update(i, 'notes', e.target.value)} className={smallInput + ' w-40'} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Summary() {
  const monthStart = todayEat().slice(0, 8) + '01';
  const [from, setFrom] = useState(monthStart);
  const [to, setTo] = useState(todayEat());
  const [department, setDepartment] = useState('');
  const [meta, setMeta] = useState(null);
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => { hrApi.meta().then(setMeta).catch(() => {}); }, []);
  useEffect(() => {
    setError('');
    hrApi.attendanceSummary({ date_from: from, date_to: to, department }).then(setRows).catch((e) => setError(e.message));
  }, [from, to, department]);

  return (
    <div>
      <div className='flex flex-wrap items-center gap-3 mb-4'>
        <input type='date' value={from} onChange={(e) => setFrom(e.target.value)} className={smallInput} />
        <span className='text-xs text-slate-400'>to</span>
        <input type='date' value={to} max={todayEat()} onChange={(e) => setTo(e.target.value)} className={smallInput} />
        <select value={department} onChange={(e) => setDepartment(e.target.value)} className={smallInput}>
          <option value=''>All departments</option>
          {meta && meta.departments.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
        <p className='ml-auto text-xs text-slate-400'>Rate = (present + late + half of half-days) / days recorded. Leave is excluded.</p>
      </div>
      {error && <p className='text-sm text-[var(--color-status-critical)] mb-3'>{error}</p>}
      <div className='bg-white border border-[var(--color-border)] rounded-lg overflow-hidden'>
        <table className='w-full text-sm'>
          <thead>
            <tr className='border-b border-[var(--color-border)] bg-slate-50'>
              <th className={thClass}>Employee</th>
              <th className={thClass}>Present</th>
              <th className={thClass}>Late</th>
              <th className={thClass}>Half day</th>
              <th className={thClass}>Absent</th>
              <th className={thClass}>Leave</th>
              <th className={thClass}>Hours</th>
              <th className={thClass}>Rate</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.staff_id} className='border-b border-[var(--color-border)] last:border-0'>
                <td className='px-4 py-2'><p className='font-medium text-[var(--color-ink)]'>{r.name}</p><p className='text-xs text-slate-400'>{r.department}</p></td>
                <td className='px-4 py-2 text-slate-600'>{r.present}</td>
                <td className='px-4 py-2 text-slate-600'>{r.late}</td>
                <td className='px-4 py-2 text-slate-600'>{r.half_day}</td>
                <td className={'px-4 py-2 ' + (r.absent ? 'text-[var(--color-status-critical)] font-medium' : 'text-slate-600')}>{r.absent}</td>
                <td className='px-4 py-2 text-slate-600'>{r.leave}</td>
                <td className='px-4 py-2 text-slate-600'>{r.hours}</td>
                <td className='px-4 py-2 text-slate-700'>{r.rate_pct === null ? '-' : r.rate_pct + '%'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function AttendanceTab({ onChanged }) {
  const [view, setView] = useState('register');
  return (
    <div className='mt-6'>
      <div className='flex gap-1 bg-slate-100 rounded-md p-1 w-fit mb-4'>
        {[['register', 'Daily register'], ['summary', 'Summary']].map(([k, label]) => (
          <button key={k} onClick={() => setView(k)} className={'px-3 py-1.5 text-xs font-medium rounded ' + (view === k ? 'bg-white text-[var(--color-primary)] shadow-sm' : 'text-slate-500')}>{label}</button>
        ))}
      </div>
      {view === 'register' ? <Register onChanged={onChanged} /> : <Summary />}
    </div>
  );
}
