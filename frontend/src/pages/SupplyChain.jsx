import { useState } from 'react';
import AppShell from '../components/AppShell';
import SupplyDashboard from '../components/SupplyDashboard';
import StockTab from '../components/StockTab';
import PurchaseOrdersTab from '../components/PurchaseOrdersTab';
import RequisitionsTab from '../components/RequisitionsTab';
import ReplenishmentTab from '../components/ReplenishmentTab';
import SuppliersTab from '../components/SuppliersTab';
import MovementsTab from '../components/MovementsTab';
import { useAuth } from '../context/AuthContext';

const TABS = [
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'stock', label: 'Stock' },
  { key: 'orders', label: 'Purchase Orders' },
  { key: 'requisitions', label: 'Requisitions' },
  { key: 'replenishment', label: 'Replenishment' },
  { key: 'suppliers', label: 'Suppliers' },
  { key: 'ledger', label: 'Ledger' },
];

export default function SupplyChain({ onNavigate }) {
  const { role } = useAuth();
  const [tab, setTab] = useState('dashboard');
  const [refreshKey, setRefreshKey] = useState(0);
  const [toast, setToast] = useState('');

  const changed = (message) => {
    setRefreshKey((k) => k + 1);
    if (message) {
      setToast(message);
      setTimeout(() => setToast(''), 5000);
    }
  };

  return (
    <AppShell activeModule='supplychain' userRole={role} onNavigate={onNavigate}>
      <div className='flex gap-6 border-b border-[var(--color-border)] overflow-x-auto'>
        {TABS.map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={'pb-3 text-sm font-medium border-b-2 whitespace-nowrap ' + (tab === t.key ? 'border-[var(--color-primary)] text-[var(--color-primary)]' : 'border-transparent text-slate-500 hover:text-slate-700')}>
            {t.label}
          </button>
        ))}
      </div>

      {toast && (
        <div className='mt-4 text-sm text-[var(--color-status-active)] bg-[var(--color-status-active-bg)] rounded-md px-4 py-2'>
          {toast}
        </div>
      )}

      {tab === 'dashboard' && <SupplyDashboard refreshKey={refreshKey} />}
      {tab === 'stock' && <StockTab refreshKey={refreshKey} onChanged={changed} />}
      {tab === 'orders' && <PurchaseOrdersTab refreshKey={refreshKey} onChanged={changed} />}
      {tab === 'requisitions' && <RequisitionsTab refreshKey={refreshKey} onChanged={changed} />}
      {tab === 'replenishment' && <ReplenishmentTab refreshKey={refreshKey} onChanged={changed} />}
      {tab === 'suppliers' && <SuppliersTab refreshKey={refreshKey} onChanged={changed} />}
      {tab === 'ledger' && <MovementsTab refreshKey={refreshKey} />}
    </AppShell>
  );
}
