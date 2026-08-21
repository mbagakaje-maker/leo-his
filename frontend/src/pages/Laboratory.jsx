import { useState } from 'react';
import AppShell from '../components/AppShell';
import LabQueue from '../components/LabQueue';
import { useAuth } from '../context/AuthContext';

export default function Laboratory({ onNavigate }) {
  const { role } = useAuth();
  const [refreshKey, setRefreshKey] = useState(0);
  const [toast, setToast] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  return (
    <AppShell activeModule='lab' userRole={role} onNavigate={onNavigate}>
      {toast && (
        <div className='mb-4 text-sm text-[var(--color-status-active)] bg-[var(--color-status-active-bg)] rounded-md px-4 py-2'>
          {toast}
        </div>
      )}
      <LabQueue refreshKey={refreshKey} onChanged={() => showToast('Result released to patient record.')} />
    </AppShell>
  );
}
