import { useEffect, useState } from 'react';
import { hrApi } from '../lib/hrApi';
import { useAuth } from '../context/AuthContext';
import { HR_OPS } from '../lib/hrRoles';
import { inputClass, primaryBtn, ghostBtn } from '../lib/supplyUtils';
import SupplyModal from './SupplyModal';

export default function LeaveRequestModal({ onClose, onSaved }) {
  const { role } = useAuth();
  const isHr = HR_OPS.includes(role);
  const [staff, setStaff] = useState([]);
  const [types, setTypes] = useState([]);
  const [staffId, setStaffId] = useState('');
  const [typeId, setTypeId] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [reason, setReason] = useState('');
  const [certificate, setCertificate] = useState('');
  const [multiple, setMultiple] = useState(false);
  const [balances, setBalances] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    hrApi.leaveTypes().then(setTypes).catch((e) => setError(e.message));
    if (isHr) hrApi.listStaff({ status: 'active' }).then(setStaff).catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    setBalances(null);
    if (isHr && !staffId) return;
    hrApi.balances(isHr ? staffId : undefined).then(setBalances).catch((e) => setError(e.message));
  }, [staffId]);

  const selected = types.find((t) => t.id === typeId);
  const balance = balances && balances.balances.find((b) => b.leave_type_id === typeId);
  const eligible = balances ? types.filter((t) => balances.balances.some((b) => b.leave_type_id === t.id)) : types;

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const result = await hrApi.createLeave({
        staff_id: isHr ? staffId : null,
        leave_type_id: typeId,
        start_date: start,
        end_date: end,
        reason: reason || null,
        medical_certificate_ref: certificate || null,
        multiple_birth: multiple,
      });
      onSaved('Leave request submitted for ' + result.days + ' day(s). Awaiting approval.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <SupplyModal title='New leave request' subtitle={isHr ? 'Submitting on behalf of an employee.' : 'Submitting for yourself.'} onClose={onClose}>
      <form onSubmit={submit} className='space-y-4'>
        {isHr && (
          <div>
            <label className='block text-sm font-medium text-slate-700 mb-1'>Employee</label>
            <select required value={staffId} onChange={(e) => { setStaffId(e.target.value); setTypeId(''); }} className={inputClass}>
              <option value=''>Select employee</option>
              {staff.map((s) => <option key={s.id} value={s.id}>{s.full_name} ({s.employee_id})</option>)}
            </select>
          </div>
        )}
        <div>
          <label className='block text-sm font-medium text-slate-700 mb-1'>Leave type</label>
          <select required value={typeId} onChange={(e) => setTypeId(e.target.value)} className={inputClass}>
            <option value=''>Select leave type</option>
            {eligible.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          {balance && (
            <p className='text-xs text-slate-500 mt-1'>
              {balance.unlimited ? 'No fixed limit.' : balance.available + ' day(s) available of ' + balance.entitlement + ' in the current cycle (' + balance.pending + ' pending).'}
            </p>
          )}
          {selected && selected.description && <p className='text-xs text-slate-400 mt-1'>{selected.description}</p>}
        </div>
        <div className='grid grid-cols-2 gap-4'>
          <div>
            <label className='block text-sm font-medium text-slate-700 mb-1'>From</label>
            <input type='date' required value={start} onChange={(e) => { setStart(e.target.value); if (!end) setEnd(e.target.value); }} className={inputClass} />
          </div>
          <div>
            <label className='block text-sm font-medium text-slate-700 mb-1'>To</label>
            <input type='date' required value={end} min={start} onChange={(e) => setEnd(e.target.value)} className={inputClass} />
          </div>
        </div>
        {selected && selected.certificate_after_days !== null && (
          <div>
            <label className='block text-sm font-medium text-slate-700 mb-1'>Medical certificate reference</label>
            <input value={certificate} onChange={(e) => setCertificate(e.target.value)} placeholder={'Required when longer than ' + selected.certificate_after_days + ' day(s)'} className={inputClass} />
          </div>
        )}
        {selected && selected.extended_entitlement_days && (
          <label className='flex items-center gap-2 text-sm text-slate-700'>
            <input type='checkbox' checked={multiple} onChange={(e) => setMultiple(e.target.checked)} />
            Multiple birth ({selected.extended_entitlement_days} days)
          </label>
        )}
        <div>
          <label className='block text-sm font-medium text-slate-700 mb-1'>Reason</label>
          <input value={reason} onChange={(e) => setReason(e.target.value)} className={inputClass} />
        </div>
        {error && <p className='text-sm text-[var(--color-status-critical)]'>{error}</p>}
        <div className='flex gap-3 pt-2'>
          <button type='button' onClick={onClose} className={ghostBtn + ' flex-1'}>Cancel</button>
          <button type='submit' disabled={saving} className={primaryBtn + ' flex-1'}>{saving ? 'Submitting...' : 'Submit request'}</button>
        </div>
      </form>
    </SupplyModal>
  );
}
