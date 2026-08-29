import { useEffect, useState } from 'react';
import { api } from '../lib/api';

const ORDER_TYPES = [
  { key: 'lab', label: 'Lab test' },
  { key: 'radiology', label: 'Imaging' },
  { key: 'referral', label: 'Referral' },
];

const RADIOLOGY_STUDIES = ['X-ray Chest', 'X-ray Limb', 'Ultrasound Abdomen', 'CT Scan Head', 'MRI Spine', 'Mammogram'];

export default function OrdersPanel({ patientId, encounterId, admissionId }) {
  const [orders, setOrders] = useState([]);
  const [labOrders, setLabOrders] = useState([]);
  const [radOrders, setRadOrders] = useState([]);
  const [orderType, setOrderType] = useState('lab');
  const [description, setDescription] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const scopeParam = admissionId ? 'admission_id=' + admissionId : 'encounter_id=' + encounterId;

  const load = () => {
    api.listOrders(scopeParam).then(setOrders).catch(() => {});
    api.listLabRequests('patient_id=' + patientId).then((all) => {
      setLabOrders(all.filter((l) => (admissionId ? l.admission_id === admissionId : l.encounter_id === encounterId)));
    }).catch(() => {});
    api.listRadiologyRequests('patient_id=' + patientId).then((all) => {
      setRadOrders(all.filter((r) => (admissionId ? r.admission_id === admissionId : r.encounter_id === encounterId)));
    }).catch(() => {});
  };

  useEffect(load, [encounterId, admissionId]);

  useEffect(() => {
    if (orderType === 'lab' && description.trim().length >= 2) {
      const timer = setTimeout(() => {
        api.listLabCatalog(description).then((results) => {
          setSuggestions(results);
          setShowSuggestions(true);
        }).catch(() => {});
      }, 200);
      return () => clearTimeout(timer);
    } else if (orderType === 'radiology' && description.trim().length >= 1) {
      const filtered = RADIOLOGY_STUDIES.filter((s) => s.toLowerCase().includes(description.toLowerCase()));
      setSuggestions(filtered.map((s) => ({ id: s, name: s })));
      setShowSuggestions(filtered.length > 0);
    } else {
      setSuggestions([]);
    }
  }, [description, orderType]);

  const selectSuggestion = (item) => {
    setDescription(item.name);
    setShowSuggestions(false);
  };

  const handleAdd = async () => {
    if (!description.trim()) return;
    setError('');
    setSaving(true);
    try {
      if (orderType === 'lab') {
        await api.createLabRequest({
          patient_id: patientId,
          encounter_id: encounterId || null,
          admission_id: admissionId || null,
          test_name: description,
        });
      } else if (orderType === 'radiology') {
        await api.createRadiologyRequest({
          patient_id: patientId,
          encounter_id: encounterId || null,
          admission_id: admissionId || null,
          study_type: description,
        });
      } else {
        await api.createOrder({
          encounter_id: encounterId || null,
          admission_id: admissionId || null,
          patient_id: patientId,
          order_type: orderType,
          description,
        });
      }
      setDescription('');
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className='border border-[var(--color-border)] rounded-md p-4'>
      <p className='text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3'>Orders</p>

      {(labOrders.length > 0 || radOrders.length > 0 || orders.length > 0) && (
        <div className='space-y-1.5 mb-3'>
          {labOrders.map((o) => (
            <div key={o.id} className='flex items-center justify-between text-xs bg-slate-50 rounded px-2 py-1.5'>
              <span className='text-slate-700'><span className='font-medium'>Lab</span> &mdash; {o.test_name}</span>
              <span className='text-slate-400 capitalize'>{o.status}</span>
            </div>
          ))}
          {radOrders.map((o) => (
            <div key={o.id} className='flex items-center justify-between text-xs bg-slate-50 rounded px-2 py-1.5'>
              <span className='text-slate-700'><span className='font-medium'>Imaging</span> &mdash; {o.study_type}</span>
              <span className='text-slate-400 capitalize'>{o.status}</span>
            </div>
          ))}
          {orders.map((o) => (
            <div key={o.id} className='flex items-center justify-between text-xs bg-slate-50 rounded px-2 py-1.5'>
              <span className='text-slate-700'><span className='font-medium capitalize'>{o.order_type}</span> &mdash; {o.description}</span>
              <span className='text-slate-400 capitalize'>{o.status}</span>
            </div>
          ))}
        </div>
      )}

      <div className='flex gap-2'>
        <select
          value={orderType}
          onChange={(e) => { setOrderType(e.target.value); setDescription(''); setShowSuggestions(false); }}
          className='px-2 py-1.5 text-xs border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]'
        >
          {ORDER_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
        </select>
        <div className='relative flex-1'>
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            onFocus={() => description.trim().length >= 1 && setShowSuggestions(true)}
            onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
            placeholder={
              orderType === 'lab' ? 'Search lab test catalog...' :
              orderType === 'radiology' ? 'e.g. X-ray Chest, CT Scan Head...' :
              'e.g. Refer to cardiology'
            }
            className='w-full px-2 py-1.5 text-xs border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]'
          />
          {showSuggestions && suggestions.length > 0 && (
            <div className='absolute top-full left-0 right-0 mt-1 bg-white border border-[var(--color-border)] rounded-md shadow-lg z-10 max-h-40 overflow-y-auto'>
              {suggestions.map((s) => (
                <button
                  key={s.id}
                  type='button'
                  onMouseDown={() => selectSuggestion(s)}
                  className='w-full text-left px-2 py-1.5 text-xs hover:bg-slate-50 border-b border-[var(--color-border)] last:border-0'
                >
                  <span className='font-medium'>{s.name}</span>
                  {s.loinc_code && <span className='text-slate-400'> &middot; LOINC {s.loinc_code}</span>}
                </button>
              ))}
            </div>
          )}
        </div>
        <button
          type='button'
          onClick={handleAdd}
          disabled={saving}
          className='px-3 py-1.5 text-xs font-medium text-white bg-[var(--color-primary)] rounded-md hover:bg-[var(--color-primary-hover)] disabled:opacity-50 whitespace-nowrap'
        >
          Add order
        </button>
      </div>
      {error && <p className='text-xs text-[var(--color-status-critical)] mt-2'>{error}</p>}
    </div>
  );
}
