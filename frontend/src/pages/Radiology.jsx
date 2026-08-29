import { useState } from 'react';
import AppShell from '../components/AppShell';
import RadiologyQueue from '../components/RadiologyQueue';
import { useAuth } from '../context/AuthContext';

export default function Radiology({ onNavigate }) {
  const { role } = useAuth();
  const [refreshKey, setRefreshKey] = useState(0);
  const [toast, setToast] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  return (
    <AppShell activeModule='radiology' userRole={role} onNavigate={onNavigate}>
      {toast && (
        <div className='mb-4 text-sm text-[var(--color-status-active)] bg-[var(--color-status-active-bg)] rounded-md px-4 py-2'>
          {toast}
        </div>
      )}
      <RadiologyQueue refreshKey={refreshKey} onChanged={() => showToast('Report released to patient record.')} />
    </AppShell>
  );
}
