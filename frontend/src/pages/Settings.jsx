import AppShell from '../components/AppShell';
import { useAuth } from '../context/AuthContext';

export default function Settings({ onNavigate }) {
  const { role } = useAuth();
  return (
    <AppShell activeModule='settings' userRole={role} onNavigate={onNavigate}>
      <h1 className='text-2xl font-semibold text-[var(--color-ink)]'>Settings</h1>
      <p className='text-sm text-slate-600 mt-1'>Account and system preferences</p>
      <div className='mt-6 border border-dashed border-[var(--color-border)] rounded-lg p-10 text-center max-w-md'>
        <p className='text-sm text-slate-500'>Settings options will appear here as they're built.</p>
      </div>
    </AppShell>
  );
}
