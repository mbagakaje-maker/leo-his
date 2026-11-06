import { useEffect, useState } from 'react';
import { hrApi } from '../lib/hrApi';
import { useAuth } from '../context/AuthContext';
import { HR_OPS } from '../lib/hrRoles';
import { formatDate, formatDateTime, money, inputClass, smallInput, primaryBtn, ghostBtn, linkBtn, dangerLink } from '../lib/supplyUtils';
import StatusPill from './StatusPill';
import SupplyModal from './SupplyModal';
import StaffFormModal from './StaffFormModal';

const STATE_PILL = { valid: 'active', no_expiry: 'active', expiring: 'pending', expired: 'critical' };
const STATE_LABEL = { valid: 'Valid', no_expiry: 'No expiry', expiring: 'Expiring', expired: 'Expired' };

function Row({ label, value }) {
  return (
    <div>
      <p className='text-xs text-slate-400'>{label}</p>
      <p className='text-sm text-slate-700'>{value || '-'}</p>
    </div>
  );
}

export default function StaffDetailModal({ staffId, onClose, onChanged }) {
  const { role } = useAuth();
  const isHr = HR_OPS.includes(role);
  const [staff, setStaff] = useState(null);
  const [meta, setMeta] = useState(null);
  const [history, setHistory] = useState([]);
  const [users, setUsers] = useState([]);
  const [linkId, setLinkId] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [terminating, setTerminating] = useState(false);
  const [endDate, setEndDate] = useState('');
  const [endReason, setEndReason] = useState('');
  const [credOpen, setCredOpen] = useState(false);
  const [cred, setCred] = useState({ credential_type: 'professional_licence', title: 'Practising licence', issuing_body: '', number: '', issued_on: '', expires_on: '', cpd_points: '' });

  const load = () => {
    hrApi.getStaff(staffId).then(setStaff).catch((e) => setError(e.message));
    if (isHr) {
      hrApi.staffHistory(staffId).then(setHistory).catch(() => {});
      hrApi.unlinkedUsers().then(setUsers).catch(() => {});
    }
  };
  useEffect(() => {
    hrApi.meta().then(setMeta).catch(() => {});
    load();
  }, [staffId]);

  const run = async (fn, message) => {
    setBusy(true);
    setError('');
    try {
      const result = await fn();
      onChanged(typeof message === 'function' ? message(result) : message);
      load();
      return result;
    } catch (e) {
      setError(e.message);
      return null;
    } finally {
      setBusy(false);
    }
  };

  if (!staff) {
    return (
      <SupplyModal title='Staff profile' onClose={onClose} width='max-w-3xl'>
        <p className='text-sm text-slate-500'>{error || 'Loading...'}</p>
      </SupplyModal>
    );
  }

  const terminated = staff.status === 'terminated';
  const addCredential = async (e) => {
    e.preventDefault();
    const payload = {
      credential_type: cred.credential_type, title: cred.title, issuing_body: cred.issuing_body || null, number: cred.number || null,
      issued_on: cred.issued_on || null, expires_on: cred.expires_on || null, cpd_points: cred.cpd_points === '' ? null : Number(cred.cpd_points),
    };
    const ok = await run(() => hrApi.addCredential(staff.id, payload), 'Credential added.');
    if (ok) setCredOpen(false);
  };

  return (
    <SupplyModal title={staff.full_name} subtitle={staff.employee_id + ' - ' + (staff.job_title || '') + ' - ' + (staff.department || '')} onClose={onClose} width='max-w-3xl'>
      {error && <p className='text-sm text-[var(--color-status-critical)] mb-3'>{error}</p>}

      <div className='flex items-center gap-3 mb-4'>
        <StatusPill status={terminated ? 'critical' : staff.status === 'suspended' ? 'pending' : 'active'}>{staff.status}</StatusPill>
        {staff.licence_status && staff.licence_status !== 'n/a' && (
          <StatusPill status={staff.licence_status === 'valid' ? 'active' : staff.licence_status === 'expiring' ? 'pending' : 'critical'}>
            {'licence ' + staff.licence_status}
          </StatusPill>
        )}
        {isHr && !terminated && (
          <span className='ml-auto flex items-center gap-3'>
            <button onClick={() => setEditOpen(true)} className={linkBtn}>Edit</button>
            {staff.status === 'active' && (
              <button disabled={busy} onClick={() => run(() => hrApi.updateStaff(staff.id, { status: 'suspended', change_reason: 'Suspended by HR' }), (r) => 'Staff suspended. ' + (r.account_note || ''))} className={dangerLink}>Suspend</button>
            )}
            {staff.status === 'suspended' && (
              <button disabled={busy} onClick={() => run(() => hrApi.updateStaff(staff.id, { status: 'active', change_reason: 'Reinstated by HR' }), (r) => 'Staff reinstated. ' + (r.account_note || ''))} className={linkBtn}>Reinstate</button>
            )}
            <button onClick={() => setTerminating(!terminating)} className={dangerLink}>End employment</button>
          </span>
        )}
      </div>

      {terminating && (
        <div className='border border-[var(--color-status-critical)] rounded-md p-3 mb-4 space-y-2 bg-[var(--color-status-critical-bg)]'>
          <p className='text-xs text-[var(--color-status-critical)]'>This disables the linked system account, cancels pending leave and clears future roster slots.</p>
          <div className='flex gap-2'>
            <input type='date' value={endDate} onChange={(e) => setEndDate(e.target.value)} className={smallInput} />
            <input value={endReason} onChange={(e) => setEndReason(e.target.value)} placeholder='Reason (resignation, contract end, dismissal...)' className={smallInput + ' flex-1'} />
            <button disabled={busy || !endDate || endReason.trim().length < 3}
              onClick={() => run(() => hrApi.terminateStaff(staff.id, { ended_at: endDate, reason: endReason }), (r) => 'Employment ended.' + (r.account_disabled ? ' System account disabled.' : ''))}
              className='px-3 py-1.5 text-xs font-medium text-white bg-[var(--color-status-critical)] rounded-md disabled:opacity-50'>
              Confirm
            </button>
          </div>
        </div>
      )}

      <div className='grid grid-cols-3 gap-4 mb-5'>
        <Row label='Cadre' value={meta && (meta.cadres.find((c) => c.key === staff.cadre) || {}).label} />
        <Row label='Employment type' value={staff.employment_type} />
        <Row label='Started' value={formatDate(staff.started_at)} />
        <Row label='Probation ends' value={staff.probation_end_date ? formatDate(staff.probation_end_date) : null} />
        <Row label='Contract ends' value={staff.contract_end_date ? formatDate(staff.contract_end_date) : null} />
        <Row label='Gender' value={staff.gender} />
        <Row label='Phone' value={staff.phone} />
        <Row label='Email' value={staff.email} />
        <Row label='Emergency contact' value={staff.emergency_contact_name ? staff.emergency_contact_name + ' (' + (staff.emergency_contact_phone || '-') + ')' : null} />
        {terminated && <Row label='Ended' value={formatDate(staff.ended_at) + ' - ' + (staff.termination_reason || '')} />}
        {staff.sensitive_visible && (
          <>
            <Row label='National ID' value={staff.national_id} />
            <Row label='TIN / NSSF' value={[staff.tin, staff.nssf_number].filter(Boolean).join(' / ')} />
            <Row label='Bank' value={[staff.bank_name, staff.bank_account].filter(Boolean).join(' - ')} />
            <Row label='Basic salary' value={staff.basic_salary !== null ? money(staff.basic_salary) : null} />
          </>
        )}
      </div>

      <div className='border-t border-[var(--color-border)] pt-4 mb-5'>
        <p className='text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2'>System account</p>
        {staff.user_id ? (
          <div className='flex items-center justify-between'>
            <p className='text-sm text-slate-700'>Linked to {staff.linked_email || 'account'}</p>
            {isHr && !terminated && <button disabled={busy} onClick={() => run(() => hrApi.unlinkUser(staff.id), 'Account unlinked.')} className={dangerLink}>Unlink</button>}
          </div>
        ) : isHr && !terminated ? (
          <div className='flex gap-2'>
            <select value={linkId} onChange={(e) => setLinkId(e.target.value)} className={smallInput + ' flex-1'}>
              <option value=''>Select an unlinked account</option>
              {users.map((u) => <option key={u.id} value={u.id}>{u.email} ({u.role})</option>)}
            </select>
            <button disabled={busy || !linkId} onClick={() => run(() => hrApi.linkUser(staff.id, linkId), 'Account linked.')} className={primaryBtn}>Link</button>
          </div>
        ) : (
          <p className='text-sm text-slate-400'>No account linked.</p>
        )}
      </div>

      <div className='border-t border-[var(--color-border)] pt-4 mb-5'>
        <div className='flex items-center justify-between mb-2'>
          <p className='text-xs font-semibold text-slate-500 uppercase tracking-wide'>Licences and credentials</p>
          {isHr && !terminated && <button onClick={() => setCredOpen(!credOpen)} className={linkBtn}>+ Add credential</button>}
        </div>

        {credOpen && (
          <form onSubmit={addCredential} className='border border-[var(--color-border)] rounded-md p-3 mb-3 space-y-2 bg-slate-50'>
            <div className='grid grid-cols-3 gap-2'>
              <select value={cred.credential_type} onChange={(e) => setCred({ ...cred, credential_type: e.target.value })} className={smallInput}>
                {meta && meta.credential_types.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
              </select>
              <input required value={cred.title} onChange={(e) => setCred({ ...cred, title: e.target.value })} placeholder='Title' className={smallInput} />
              <input list='bodies' value={cred.issuing_body} onChange={(e) => setCred({ ...cred, issuing_body: e.target.value })} placeholder='Issuing body' className={smallInput} />
              <datalist id='bodies'>{meta && meta.issuing_bodies.map((b) => <option key={b} value={b} />)}</datalist>
              <input value={cred.number} onChange={(e) => setCred({ ...cred, number: e.target.value })} placeholder='Licence / reg. number' className={smallInput} />
              <input type='date' value={cred.issued_on} onChange={(e) => setCred({ ...cred, issued_on: e.target.value })} className={smallInput} title='Issued on' />
              <input type='date' value={cred.expires_on} onChange={(e) => setCred({ ...cred, expires_on: e.target.value })} className={smallInput} title='Expires on' />
              <input type='number' min='0' value={cred.cpd_points} onChange={(e) => setCred({ ...cred, cpd_points: e.target.value })} placeholder='CPD points' className={smallInput} />
            </div>
            <div className='flex justify-end gap-3'>
              <button type='button' onClick={() => setCredOpen(false)} className='text-xs text-slate-500 hover:underline'>Cancel</button>
              <button type='submit' disabled={busy} className={primaryBtn}>Save credential</button>
            </div>
          </form>
        )}

        {staff.credentials.length === 0 ? (
          <p className='text-sm text-slate-400'>No credentials recorded.</p>
        ) : (
          <div className='space-y-2'>
            {staff.credentials.map((c) => (
              <div key={c.id} className='flex items-center justify-between border border-[var(--color-border)] rounded-md px-3 py-2'>
                <div>
                  <p className='text-sm text-slate-700'>{c.title}{c.number ? ' - ' + c.number : ''}</p>
                  <p className='text-xs text-slate-400'>
                    {c.issuing_body || 'Issuer not set'}{c.expires_on ? ' - expires ' + formatDate(c.expires_on) : ''}{c.cpd_points !== null ? ' - ' + c.cpd_points + ' CPD points' : ''}
                  </p>
                </div>
                <div className='flex items-center gap-3'>
                  <StatusPill status={STATE_PILL[c.state]}>{STATE_LABEL[c.state]}</StatusPill>
                  {c.verified ? <span className='text-xs text-[var(--color-status-active)]'>Verified</span>
                    : isHr && <button disabled={busy} onClick={() => run(() => hrApi.verifyCredential(c.id), 'Credential verified against the issuer record.')} className={linkBtn}>Verify</button>}
                  {isHr && <button disabled={busy} onClick={() => run(() => hrApi.deleteCredential(c.id), 'Credential removed.')} className={dangerLink}>Remove</button>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {isHr && (
        <div className='border-t border-[var(--color-border)] pt-4'>
          <p className='text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2'>Employment history</p>
          {history.length === 0 ? (
            <p className='text-sm text-slate-400'>No tracked changes yet.</p>
          ) : (
            <div className='space-y-1'>
              {history.map((h) => (
                <p key={h.id} className='text-xs text-slate-600'>
                  <span className='text-slate-400'>{formatDateTime(h.changed_at)}</span> - {h.field.replace('_', ' ')}: {h.old_value || '-'} to {h.new_value || '-'}{h.reason ? ' (' + h.reason + ')' : ''}
                </p>
              ))}
            </div>
          )}
        </div>
      )}

      <div className='flex justify-end pt-4'>
        <button onClick={onClose} className={ghostBtn}>Close</button>
      </div>

      {editOpen && (
        <StaffFormModal staff={staff} onClose={() => setEditOpen(false)} onSaved={(m) => { setEditOpen(false); onChanged(m); load(); }} />
      )}
    </SupplyModal>
  );
}
