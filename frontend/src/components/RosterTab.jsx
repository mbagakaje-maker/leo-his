import { useEffect, useState } from 'react';
import { hrApi } from '../lib/hrApi';
import { useAuth } from '../context/AuthContext';
import { HR_OPS } from '../lib/hrRoles';
import { smallInput, ghostBtn, thClass } from '../lib/supplyUtils';

const todayEat = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Dar_es_Salaam' });

function addDays(dateStr, n) {
  const d = new Date(dateStr + 'T00:00:00');
  d.setDate(d.getDate() + n);
  return d.toLocaleDateString('en-CA');
}

function mondayOf(dateStr) {
  const d = new Date(dateStr + 'T00:00:00');
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.toLocaleDateString('en-CA');
}

function dayLabel(dateStr) {
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short' });
}

export default function RosterTab({ onChanged }) {
  const { role } = useAuth();
  const isHr = HR_OPS.includes(role);
  const [meta, setMeta] = useState(null);
  const [department, setDepartment] = useState('OPD');
  const [weekStart, setWeekStart] = useState(mondayOf(todayEat()));
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busyCell, setBusyCell] = useState('');

  useEffect(() => { hrApi.meta().then(setMeta).catch(() => {}); }, []);

  const load = () => {
    setError('');
    hrApi.roster({ week_start: weekStart, department }).then(setData).catch((e) => setError(e.message));
  };
  useEffect(load, [weekStart, department]);

  const change = async (staffId, day, shiftId) => {
    setBusyCell(staffId + day);
    setError('');
    try {
      const r = await hrApi.setRoster({ staff_id: staffId, work_date: day, shift_id: shiftId || null });
      if (r.warnings && r.warnings.length) onChanged('Roster saved with warnings: ' + r.warnings.join(' '));
      load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyCell('');
    }
  };

  const today = todayEat();

  return (
    <div className='mt-6'>
      <div className='flex flex-wrap items-center gap-3 mb-4'>
        <select value={department} onChange={(e) => setDepartment(e.target.value)} className={smallInput}>
          {meta && meta.departments.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
        <button onClick={() => setWeekStart(addDays(weekStart, -7))} className={ghostBtn}>Previous week</button>
        <span className='text-sm text-slate-600'>Week of {dayLabel(weekStart)}</span>
        <button onClick={() => setWeekStart(addDays(weekStart, 7))} className={ghostBtn}>Next week</button>
        <p className='ml-auto text-xs text-slate-400'>Past days are locked. Expired clinical licences and approved leave block a slot.</p>
      </div>
      {error && <p className='text-sm text-[var(--color-status-critical)] mb-3'>{error}</p>}

      {!data ? <p className='text-sm text-slate-500'>Loading roster...</p> : data.staff.length === 0 ? (
        <div className='border border-dashed border-[var(--color-border)] rounded-lg p-10 text-center'>
          <p className='text-sm text-slate-500'>No active staff in this department.</p>
        </div>
      ) : (
        <div className='bg-white border border-[var(--color-border)] rounded-lg overflow-x-auto'>
          <table className='w-full text-sm'>
            <thead>
              <tr className='border-b border-[var(--color-border)] bg-slate-50'>
                <th className={thClass}>Employee</th>
                {data.days.map((d) => (
                  <th key={d} className={thClass + (data.holidays[d] ? ' text-[var(--color-status-pending)]' : '')} title={data.holidays[d] || ''}>{dayLabel(d)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.staff.map((s) => (
                <tr key={s.staff_id} className='border-b border-[var(--color-border)] last:border-0'>
                  <td className='px-4 py-2'>
                    <p className='font-medium text-[var(--color-ink)]'>{s.name}</p>
                    <p className={'text-xs ' + (s.licence_status === 'expired' ? 'text-[var(--color-status-critical)]' : 'text-slate-400')}>
                      {s.job_title}{s.licence_status === 'expired' ? ' - licence expired' : ''}
                    </p>
                  </td>
                  {data.days.map((d) => {
                    const cell = s.cells[d];
                    return (
                      <td key={d} className='px-2 py-2'>
                        {cell.leave ? (
                          <span className='text-xs text-slate-400'>Leave</span>
                        ) : (
                          <select
                            disabled={!isHr || d < today || busyCell === s.staff_id + d}
                            value={cell.shift_id || ''}
                            onChange={(e) => change(s.staff_id, d, e.target.value)}
                            className={smallInput + ' w-20'}
                          >
                            <option value=''>-</option>
                            {data.shifts.map((sh) => <option key={sh.id} value={sh.id}>{sh.code}</option>)}
                          </select>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
              <tr className='bg-slate-50'>
                <td className='px-4 py-2 text-xs font-medium text-slate-500'>Coverage</td>
                {data.days.map((d) => (
                  <td key={d} className='px-2 py-2 text-xs text-slate-500'>
                    {Object.keys(data.coverage[d]).length === 0 ? <span className='text-[var(--color-status-pending)]'>none</span>
                      : Object.keys(data.coverage[d]).map((code) => <span key={code} className='block'>{code}: {data.coverage[d][code]}</span>)}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}
      {data && (
        <p className='text-xs text-slate-400 mt-3'>
          Shifts: {data.shifts.map((s) => s.code + ' = ' + s.name + ' ' + s.start_time + '-' + s.end_time).join('  |  ')}
        </p>
      )}
    </div>
  );
}
