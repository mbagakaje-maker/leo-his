import { useState } from 'react';
import AppShell from '../components/AppShell';
import DispensingQueue from '../components/DispensingQueue';
import InventoryList from '../components/InventoryList';
import AddStockModal from '../components/AddStockModal';
import { useAuth } from '../context/AuthContext';

const TABS = [
  { key: 'dispensing', label: 'Dispensing Queue' },
  { key: 'inventory', label: 'Inventory' },
];

export default function Pharmacy({ onNavigate }) {
  const { role } = useAuth();
  const [tab, setTab] = useState('dispensing');
  const [refreshKey, setRefreshKey] = useState(0);
  const [stockModalOpen, setStockModalOpen] = useState(false);
  const [toast, setToast] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  return (
    <AppShell activeModule='pharmacy' userRole={role} onNavigate={onNavigate}>
      <div className='flex items-center justify-between'>
        <div className='flex gap-6 border-b border-[var(--color-border)] -mb-px'>
          {TABS.map((t) => (
            <button key={t.key} onClick={() => setTab(t.key)}
              className={'pb-3 text-sm font-medium border-b-2 ' + (tab === t.key ? 'border-[var(--color-primary)] text-[var(--color-primary)]' : 'border-transparent text-slate-500 hover:text-slate-700')}>
              {t.label}
            </button>
          ))}
        </div>
        {tab === 'inventory' && (
          <button onClick={() => setStockModalOpen(true)}
            className='px-4 py-2 text-sm font-medium text-white bg-[var(--color-primary)] rounded-md hover:bg-[var(--color-primary-hover)]'>
            + Add stock
          </button>
        )}
      </div>

      {toast && (
        <div className='mt-4 text-sm text-[var(--color-status-active)] bg-[var(--color-status-active-bg)] rounded-md px-4 py-2'>
          {toast}
        </div>
      )}

      {tab === 'dispensing' && (
        <DispensingQueue refreshKey={refreshKey} onChanged={() => showToast('Medication dispensed and inventory updated.')} />
      )}
      {tab === 'inventory' && <InventoryList refreshKey={refreshKey} />}

      <AddStockModal
        open={stockModalOpen}
        onClose={() => setStockModalOpen(false)}
        onAdded={() => { setRefreshKey((k) => k + 1); showToast('Stock added successfully.'); }}
      />
    </AppShell>
  );
}
