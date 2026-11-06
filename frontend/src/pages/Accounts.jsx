import { useState } from 'react';
import AppShell from '../components/AppShell';
import AccountsDashboard from '../components/AccountsDashboard';
import InvoiceList from '../components/InvoiceList';
import ClaimsList from '../components/ClaimsList';
import ExpensesList from '../components/ExpensesList';
import FinanceReportsTab from '../components/FinanceReportsTab';
import CreateInvoiceModal from '../components/CreateInvoiceModal';
import RecordPaymentModal from '../components/RecordPaymentModal';
import InvoiceDetailModal from '../components/InvoiceDetailModal';
import SubmitClaimModal from '../components/SubmitClaimModal';
import AddExpenseModal from '../components/AddExpenseModal';
import { useAuth } from '../context/AuthContext';

const TABS = [
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'invoices', label: 'Invoices' },
  { key: 'claims', label: 'Insurance Claims' },
  { key: 'expenses', label: 'Expenses' },
  { key: 'reports', label: 'Reports' },
];

export default function Accounts({ onNavigate }) {
  const { role } = useAuth();
  const [tab, setTab] = useState('dashboard');
  const [createOpen, setCreateOpen] = useState(false);
  const [claimOpen, setClaimOpen] = useState(false);
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [paying, setPaying] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [viewingPatient, setViewingPatient] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [toast, setToast] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const buttonClass = 'px-4 py-2 text-sm font-medium text-white bg-[var(--color-primary)] rounded-md hover:bg-[var(--color-primary-hover)]';

  return (
    <AppShell activeModule='accounts' userRole={role} onNavigate={onNavigate}>
      <div className='flex items-center justify-between'>
        <div className='flex gap-6 border-b border-[var(--color-border)] -mb-px'>
          {TABS.map((t) => (
            <button key={t.key} onClick={() => setTab(t.key)}
              className={'pb-3 text-sm font-medium border-b-2 ' + (tab === t.key ? 'border-[var(--color-primary)] text-[var(--color-primary)]' : 'border-transparent text-slate-500 hover:text-slate-700')}>
              {t.label}
            </button>
          ))}
        </div>
        {tab === 'invoices' && <button onClick={() => setCreateOpen(true)} className={buttonClass}>+ Create invoice</button>}
        {tab === 'claims' && <button onClick={() => setClaimOpen(true)} className={buttonClass}>+ Submit claim</button>}
        {tab === 'expenses' && <button onClick={() => setExpenseOpen(true)} className={buttonClass}>+ Record expense</button>}
      </div>

      {toast && (
        <div className='mt-4 text-sm text-[var(--color-status-active)] bg-[var(--color-status-active-bg)] rounded-md px-4 py-2'>
          {toast}
        </div>
      )}

      {tab === 'dashboard' && <AccountsDashboard key={refreshKey} />}
      {tab === 'invoices' && (
        <InvoiceList
          refreshKey={refreshKey}
          onPay={setPaying}
          onView={(inv, patient) => { setViewing(inv.id); setViewingPatient(patient); }}
        />
      )}
      {tab === 'claims' && (
        <ClaimsList
          refreshKey={refreshKey}
          onChanged={(status) => {
            setRefreshKey((k) => k + 1);
            showToast(status === 'paid' ? 'Claim paid. Payment recorded against the invoice.' : 'Claim marked ' + status + '.');
          }}
        />
      )}
      {tab === 'expenses' && <ExpensesList refreshKey={refreshKey} />}
      {tab === 'reports' && <FinanceReportsTab key={refreshKey} />}

      <CreateInvoiceModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={() => { setRefreshKey((k) => k + 1); showToast('Invoice created successfully.'); }}
      />

      <SubmitClaimModal
        open={claimOpen}
        onClose={() => setClaimOpen(false)}
        onSubmitted={() => { setRefreshKey((k) => k + 1); showToast('Insurance claim submitted.'); }}
      />

      <AddExpenseModal
        open={expenseOpen}
        onClose={() => setExpenseOpen(false)}
        onSaved={() => { setRefreshKey((k) => k + 1); showToast('Expense recorded.'); }}
      />

      <RecordPaymentModal
        invoice={paying}
        onClose={() => setPaying(null)}
        onRecorded={() => { setRefreshKey((k) => k + 1); showToast('Payment recorded successfully.'); }}
      />

      <InvoiceDetailModal
        invoiceId={viewing}
        patient={viewingPatient}
        onClose={() => setViewing(null)}
        onPay={(inv) => { setViewing(null); setPaying(inv); }}
      />
    </AppShell>
  );
}
