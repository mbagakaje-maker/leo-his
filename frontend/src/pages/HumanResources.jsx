import { useState } from 'react';
import AppShell from '../components/AppShell';
import HrDashboard from '../components/HrDashboard';
import StaffTab from '../components/StaffTab';
import LeaveTab from '../components/LeaveTab';
import AttendanceTab from '../components/AttendanceTab';
import RosterTab from '../components/RosterTab';
import HrSettingsTab from '../components/HrSettingsTab';
import { useAuth } from '../context/AuthContext';

const TABS = [
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'staff', label: 'Staff' },
  { key: 'leave', label: 'Leave' },
  { key: 'attendance', label: 'Attendance' },
  { key: 'roster', label: 'Duty Roster' },
  { key: 'settings', label: 'Settings' },
];

export default function HumanResources({ onNavigate }) {
  const { role } = useAuth();
  const [tab, setTab] = useState('dashboard');
  const [refreshKey, setRefreshKey] = useState(0);
  const [toast, setToast] = useState('');

  const changed = (message) => {
    setRefreshKey((k) => k + 1);
    if (message) {
      setToast(message);
      setTimeout(() => setToast(''), 6000);
    }
  };

  return (
    <AppShell activeModule='hr' userRole={role} onNavigate={onNavigate}>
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

      {tab === 'dashboard' && <HrDashboard refreshKey={refreshKey} />}
      {tab === 'staff' && <StaffTab refreshKey={refreshKey} onChanged={changed} />}
      {tab === 'leave' && <LeaveTab refreshKey={refreshKey} onChanged={changed} />}
      {tab === 'attendance' && <AttendanceTab onChanged={changed} />}
      {tab === 'roster' && <RosterTab onChanged={changed} />}
      {tab === 'settings' && <HrSettingsTab refreshKey={refreshKey} onChanged={changed} />}
    </AppShell>
  );
}
