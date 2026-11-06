import { useEffect, useState } from 'react';
import { supplyApi } from '../lib/supplyApi';
import { useAuth } from '../context/AuthContext';
import { inputClass, primaryBtn, ghostBtn, linkBtn, dangerLink, thClass } from '../lib/supplyUtils';
import StatusPill from './StatusPill';
import SupplyModal from './SupplyModal';

function AddSupplierModal({ onClose, onSaved }) {
  const [form, setForm] = useState({ name: '', contact_person: '', phone: '', email: '', address: '', payment_terms: '', default_lead_time_days: 7 });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await supplyApi.createSupplier({
        name: form.name,
        contact_person: form.contact_person || null,
        phone: form.phone || null,
        email: form.email || null,
        address: form.address || null,
        payment_terms: form.payment_terms || null,
        default_lead_time_days: Number(form.default_lead_time_days) || 0,
      });
      onSaved('Supplier added.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <SupplyModal title='Add supplier' onClose={onClose}>
      <form onSubmit={submit} className='space-y-4'>
        <div>
          <label className='block text-sm font-medium text-slate-700 mb-1'>Name</label>
          <input required value={form.name} onChange={set('name')} className={inputClass} />
        </div>
        <div className='grid grid-cols-2 gap-4'>
          <div>
            <label className='block text-sm font-medium text-slate-700 mb-1'>Contact person</label>
            <input value={form.contact_person} onChange={set('contact_person')} className={inputClass} />
          </div>
          <div>
            <label className='block text-sm font-medium text-slate-700 mb-1'>Phone</label>
            <input value={form.phone} onChange={set('phone')} className={inputClass} />
          </div>
        </div>
        <div className='grid grid-cols-2 gap-4'>
          <div>
            <label className='block text-sm font-medium text-slate-700 mb-1'>Email</label>
            <input type='email' value={form.email} onChange={set('email')} className={inputClass} />
          </div>
          <div>
            <label className='block text-sm font-medium text-slate-700 mb-1'>Default lead time (days)</label>
            <input type='number' min='0' value={form.default_lead_time_days} onChange={set('default_lead_time_days')} className={inputClass} />
          </div>
        </div>
        <div>
          <label className='block text-sm font-medium text-slate-700 mb-1'>Address</label>
          <input value={form.address} onChange={set('address')} className={inputClass} />
        </div>
        <div>
          <label className='block text-sm font-medium text-slate-700 mb-1'>Payment terms</label>
          <input value={form.payment_terms} onChange={set('payment_terms')} placeholder='e.g. Net 30 days' className={inputClass} />
        </div>
        {error && <p className='text-sm text-[var(--color-status-critical)]'>{error}</p>}
        <div className='flex gap-3 pt-2'>
          <button type='button' onClick={onClose} className={ghostBtn + ' flex-1'}>Cancel</button>
          <button type='submit' disabled={saving} className={primaryBtn + ' flex-1'}>{saving ? 'Saving...' : 'Add supplier'}</button>
        </div>
      </form>
    </SupplyModal>
  );
}

const pct = (v) => (v === null || v === undefined ? '-' : v + '%');

export default function SuppliersTab({ refreshKey, onChanged }) {
  const { role } = useAuth();
  const canManage = role === 'supplychain' || role === 'management';
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const load = () => {
    setLoading(true);
    supplyApi.supplierPerformance()
      .then(setRows)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };
  useEffect(load, [refreshKey]);

  const toggle = async (s) => {
    setBusyId(s.id);
    setError('');
    try {
      await supplyApi.updateSupplier(s.id, { status: s.status === 'active' ? 'inactive' : 'active' });
      onChanged('Supplier ' + (s.status === 'active' ? 'deactivated' : 'reactivated') + '.');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className='mt-6'>
      <div className='flex items-center justify-between mb-4'>
        <p className='text-xs text-slate-500'>On-time rate, fill rate and lead time are calculated from real purchase orders and goods receipts.</p>
        {canManage && <button onClick={() => setAddOpen(true)} className={primaryBtn}>+ Add supplier</button>}
      </div>
      {error && <p className='text-sm text-[var(--color-status-critical)] mb-3'>{error}</p>}

      {loading ? (
        <p className='text-sm text-slate-500'>Loading suppliers...</p>
      ) : rows.length === 0 ? (
        <div className='border border-dashed border-[var(--color-border)] rounded-lg p-10 text-center'>
          <p className='text-sm text-slate-500'>No suppliers yet.</p>
        </div>
      ) : (
        <div className='bg-white border border-[var(--color-border)] rounded-lg overflow-hidden'>
          <table className='w-full text-sm'>
            <thead>
              <tr className='border-b border-[var(--color-border)] bg-slate-50'>
                <th className={thClass}>Supplier</th>
                <th className={thClass}>Terms</th>
                <th className={thClass}>Orders</th>
                <th className={thClass}>On-time</th>
                <th className={thClass}>Fill rate</th>
                <th className={thClass}>Lead time</th>
                <th className={thClass}>Status</th>
                <th className={thClass}></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id} className='border-b border-[var(--color-border)] last:border-0 hover:bg-slate-50'>
                  <td className='px-4 py-3'>
                    <p className='font-medium text-[var(--color-ink)]'>{s.name}</p>
                    <p className='text-xs text-slate-400'>{[s.contact_person, s.phone, s.email].filter(Boolean).join(' - ') || '-'}</p>
                  </td>
                  <td className='px-4 py-3 text-slate-600'>{s.payment_terms || '-'}</td>
                  <td className='px-4 py-3 text-slate-600'>{s.orders}</td>
                  <td className='px-4 py-3 text-slate-600'>{pct(s.on_time_pct)}</td>
                  <td className='px-4 py-3 text-slate-600'>{pct(s.fill_rate_pct)}</td>
                  <td className='px-4 py-3 text-slate-600'>
                    {s.avg_lead_time_days !== null ? s.avg_lead_time_days + ' d (actual)' : s.default_lead_time_days + ' d (default)'}
                  </td>
                  <td className='px-4 py-3'><StatusPill status={s.status === 'active' ? 'active' : 'critical'}>{s.status}</StatusPill></td>
                  <td className='px-4 py-3 text-right'>
                    {canManage && (
                      <button onClick={() => toggle(s)} disabled={busyId === s.id} className={s.status === 'active' ? dangerLink : linkBtn}>
                        {s.status === 'active' ? 'Deactivate' : 'Reactivate'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {addOpen && <AddSupplierModal onClose={() => setAddOpen(false)} onSaved={(m) => { setAddOpen(false); onChanged(m); }} />}
    </div>
  );
}
