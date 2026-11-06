import { useEffect, useState } from 'react';
import { hrApi } from '../lib/hrApi';
import { useAuth } from '../context/AuthContext';
import { HR_OPS } from '../lib/hrRoles';
import { formatDate, num, inputClass, smallInput, primaryBtn, ghostBtn, linkBtn, dangerLink, thClass } from '../lib/supplyUtils';
import StatusPill from './StatusPill';
import SupplyModal from './SupplyModal';

function LeaveTypeModal({ type, onClose, onSaved }) {
  const [form, setForm] = useState({
    entitlement_days: type.entitlement_days ?? '', extended_entitlement_days: type.extended_entitlement_days ?? '',
    cycle_months: type.cycle_months ?? 12, day_count_mode: type.day_count_mode, full_pay_days: type.full_pay_days ?? '',
    certificate_after_days: type.certificate_after_days ?? '', min_service_months: type.min_service_months ?? 0, is_active: type.is_active,
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await hrApi.updateLeaveType(type.id, {
        entitlement_days: num(form.entitlement_days), extended_entitlement_days: num(form.extended_entitlement_days),
        cycle_months: num(form.cycle_months), day_count_mode: form.day_count_mode, full_pay_days: num(form.full_pay_days),
        certificate_after_days: num(form.certificate_after_days), min_service_months: num(form.min_service_months) || 0, is_active: form.is_active,
      });
      onSaved(type.name + ' updated.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const Field = ({ label, k, hint }) => (
    <div>
      <label className='block text-sm font-medium text-slate-700 mb-1'>{label}</label>
      <input type='number' min='0' value={form[k]} onChange={set(k)} className={inputClass} />
      {hint && <p className='text-xs text-slate-400 mt-1'>{hint}</p>}
    </div>
  );

  return (
    <SupplyModal title={'Edit: ' + type.name} subtitle={type.is_statutory ? 'Statutory minimum. Do not set below the current law.' : 'Facility policy.'} onClose={onClose} width='max-w-lg'>
      <form onSubmit={submit} className='space-y-4'>
        <div className='grid grid-cols-2 gap-4'>
          <Field label='Entitlement (days)' k='entitlement_days' hint='Blank means unlimited.' />
          <Field label='Extended entitlement' k='extended_entitlement_days' hint='For example multiple births.' />
          <Field label='Cycle (months)' k='cycle_months' />
          <Field label='Full-pay days' k='full_pay_days' hint='Days at full pay before half pay.' />
          <Field label='Certificate needed after (days)' k='certificate_after_days' hint='Blank means never.' />
          <Field label='Minimum service (months)' k='min_service_months' />
        </div>
        <div>
          <label className='block text-sm font-medium text-slate-700 mb-1'>Day counting</label>
          <select value={form.day_count_mode} onChange={set('day_count_mode')} className={inputClass}>
            <option value='calendar'>Calendar days (weekends and holidays count)</option>
            <option value='working'>Working days (Mon to Fri, excluding public holidays)</option>
          </select>
        </div>
        <label className='flex items-center gap-2 text-sm text-slate-700'>
          <input type='checkbox' checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} /> Active
        </label>
        {error && <p className='text-sm text-[var(--color-status-critical)]'>{error}</p>}
        <div className='flex gap-3'>
          <button type='button' onClick={onClose} className={ghostBtn + ' flex-1'}>Cancel</button>
          <button type='submit' disabled={saving} className={primaryBtn + ' flex-1'}>{saving ? 'Saving...' : 'Save'}</button>
        </div>
      </form>
    </SupplyModal>
  );
}

export default function HrSettingsTab({ refreshKey, onChanged }) {
  const { role } = useAuth();
  const isHr = HR_OPS.includes(role);
  const [types, setTypes] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [year, setYear] = useState(new Date().getFullYear());
  const [editType, setEditType] = useState(null);
  const [holiday, setHoliday] = useState({ date: '', name: '' });
  const [shift, setShift] = useState({ code: '', name: '', start_time: '07:00', end_time: '15:00', is_night: false, is_oncall: false });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => {
    hrApi.leaveTypes(true).then(setTypes).catch((e) => setError(e.message));
    hrApi.shifts(true).then(setShifts).catch((e) => setError(e.message));
    hrApi.holidays(year).then(setHolidays).catch((e) => setError(e.message));
  };
  useEffect(load, [refreshKey, year]);

  const run = async (fn, message) => {
    setBusy(true);
    setError('');
    try {
      await fn();
      onChanged(message);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className='mt-6 space-y-8'>
      {error && <p className='text-sm text-[var(--color-status-critical)]'>{error}</p>}

      {types.length === 0 && isHr && (
        <div className='bg-white border border-[var(--color-border)] rounded-lg p-5'>
          <p className='text-sm font-medium text-[var(--color-ink)] mb-1'>First-time setup</p>
          <p className='text-xs text-slate-500 mb-3'>Load the Tanzanian leave types, standard shifts (Morning, Evening, Night, On call) and fixed-date public holidays. You can edit everything afterwards.</p>
          <button disabled={busy} onClick={() => run(() => hrApi.seedDefaults(), 'HR defaults loaded.')} className={primaryBtn}>Load HR defaults</button>
        </div>
      )}

      <section>
        <p className='text-sm font-medium text-[var(--color-ink)] mb-1'>Leave types</p>
        <p className='text-xs text-slate-500 mb-3'>Defaults follow the Employment and Labour Relations Act, 2004. Statutory values should be confirmed against the current law with your legal advisor.</p>
        <div className='bg-white border border-[var(--color-border)] rounded-lg overflow-hidden'>
          <table className='w-full text-sm'>
            <thead>
              <tr className='border-b border-[var(--color-border)] bg-slate-50'>
                <th className={thClass}>Leave</th>
                <th className={thClass}>Entitlement</th>
                <th className={thClass}>Cycle</th>
                <th className={thClass}>Counting</th>
                <th className={thClass}>Pay</th>
                <th className={thClass}>Basis</th>
                <th className={thClass}></th>
              </tr>
            </thead>
            <tbody>
              {types.map((t) => (
                <tr key={t.id} className='border-b border-[var(--color-border)] last:border-0'>
                  <td className='px-4 py-2 font-medium text-[var(--color-ink)]'>{t.name}{!t.is_active ? ' (inactive)' : ''}</td>
                  <td className='px-4 py-2 text-slate-600'>{t.entitlement_days === null ? 'No limit' : t.entitlement_days + (t.extended_entitlement_days ? ' (' + t.extended_entitlement_days + ' multiple birth)' : '')}</td>
                  <td className='px-4 py-2 text-slate-600'>{t.cycle_months} months</td>
                  <td className='px-4 py-2 text-slate-600'>{t.day_count_mode}</td>
                  <td className='px-4 py-2 text-slate-600'>{!t.paid ? 'Unpaid' : t.full_pay_days ? t.full_pay_days + ' full, then half' : 'Full'}</td>
                  <td className='px-4 py-2'><StatusPill status={t.is_statutory ? 'active' : 'pending'}>{t.is_statutory ? 'statutory' : 'policy'}</StatusPill></td>
                  <td className='px-4 py-2 text-right'>{isHr && <button onClick={() => setEditType(t)} className={linkBtn}>Edit</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <p className='text-sm font-medium text-[var(--color-ink)] mb-3'>Shifts</p>
        <div className='bg-white border border-[var(--color-border)] rounded-lg overflow-hidden mb-3'>
          <table className='w-full text-sm'>
            <tbody>
              {shifts.map((s) => (
                <tr key={s.id} className='border-b border-[var(--color-border)] last:border-0'>
                  <td className='px-4 py-2 font-medium text-[var(--color-ink)]'>{s.code}</td>
                  <td className='px-4 py-2 text-slate-600'>{s.name}</td>
                  <td className='px-4 py-2 text-slate-600'>{s.start_time} - {s.end_time} ({s.hours} h){s.is_oncall ? ' on call' : ''}</td>
                  <td className='px-4 py-2 text-right'>
                    {isHr && <button disabled={busy} onClick={() => run(() => hrApi.updateShift(s.id, { is_active: !s.is_active }), 'Shift ' + (s.is_active ? 'deactivated' : 'activated') + '.')} className={s.is_active ? dangerLink : linkBtn}>{s.is_active ? 'Deactivate' : 'Activate'}</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {isHr && (
          <div className='flex flex-wrap items-center gap-2'>
            <input value={shift.code} onChange={(e) => setShift({ ...shift, code: e.target.value })} placeholder='Code' className={smallInput + ' w-20'} />
            <input value={shift.name} onChange={(e) => setShift({ ...shift, name: e.target.value })} placeholder='Name' className={smallInput} />
            <input type='time' value={shift.start_time} onChange={(e) => setShift({ ...shift, start_time: e.target.value })} className={smallInput} />
            <input type='time' value={shift.end_time} onChange={(e) => setShift({ ...shift, end_time: e.target.value })} className={smallInput} />
            <label className='text-xs text-slate-600 flex items-center gap-1'><input type='checkbox' checked={shift.is_oncall} onChange={(e) => setShift({ ...shift, is_oncall: e.target.checked })} /> On call</label>
            <button disabled={busy || !shift.code || !shift.name} onClick={() => run(() => hrApi.createShift({ ...shift, is_night: shift.end_time <= shift.start_time }), 'Shift added.')} className={primaryBtn}>Add shift</button>
          </div>
        )}
      </section>

      <section>
        <div className='flex items-center gap-3 mb-3'>
          <p className='text-sm font-medium text-[var(--color-ink)]'>Public holidays</p>
          <select value={year} onChange={(e) => setYear(Number(e.target.value))} className={smallInput}>
            {[year - 1, year, year + 1].filter((v, i, a) => a.indexOf(v) === i).map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
        <p className='text-xs text-slate-500 mb-3'>Only fixed-date holidays are loaded by default. Add Good Friday, Easter Monday, Eid and Maulid each year, plus any special holiday declared by government.</p>
        <div className='bg-white border border-[var(--color-border)] rounded-lg overflow-hidden mb-3'>
          <table className='w-full text-sm'>
            <tbody>
              {holidays.length === 0 && <tr><td className='px-4 py-3 text-xs text-slate-400'>No holidays set for {year}.</td></tr>}
              {holidays.map((h) => (
                <tr key={h.id} className='border-b border-[var(--color-border)] last:border-0'>
                  <td className='px-4 py-2 text-slate-600'>{formatDate(h.date)}</td>
                  <td className='px-4 py-2 font-medium text-[var(--color-ink)]'>{h.name}</td>
                  <td className='px-4 py-2 text-xs text-slate-400'>{h.source}</td>
                  <td className='px-4 py-2 text-right'>{isHr && <button disabled={busy} onClick={() => run(() => hrApi.deleteHoliday(h.id), 'Holiday removed.')} className={dangerLink}>Remove</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {isHr && (
          <div className='flex items-center gap-2'>
            <input type='date' value={holiday.date} onChange={(e) => setHoliday({ ...holiday, date: e.target.value })} className={smallInput} />
            <input value={holiday.name} onChange={(e) => setHoliday({ ...holiday, name: e.target.value })} placeholder='Holiday name' className={smallInput + ' w-56'} />
            <button disabled={busy || !holiday.date || !holiday.name} onClick={() => run(async () => { await hrApi.addHoliday(holiday); setHoliday({ date: '', name: '' }); }, 'Holiday added.')} className={primaryBtn}>Add holiday</button>
          </div>
        )}
      </section>

      {editType && <LeaveTypeModal type={editType} onClose={() => setEditType(null)} onSaved={(m) => { setEditType(null); onChanged(m); }} />}
    </div>
  );
}
