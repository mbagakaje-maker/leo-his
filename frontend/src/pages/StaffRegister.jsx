import { useState } from 'react';
import AppShell from '../components/AppShell';
import UserDirectory from '../components/UserDirectory';
import AuditLogViewer from '../components/AuditLogViewer';
import ITDashboard from '../components/ITDashboard';
import ReportsTab from '../components/ReportsTab';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';

const ROLES = [
  'sys_admin', 'sys_support', 'doctor', 'clinical_officer', 'nurse',
  'labtech', 'radiologist', 'pharmacist', 'physiotherapist',
  'management', 'accounts', 'reception', 'hr', 'supplychain',
];

const DEPARTMENTS = [
  'Reception', 'OPD', 'IPD', 'Laboratory', 'Radiology', 'Pharmacy',
  'Accounts', 'Supply Chain', 'HR', 'IT', 'Management',
];

const emptyForm = { email: '', password: '', role: ROLES[2], department: DEPARTMENTS[0] };

function generatePassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  let pwd = '';
  for (let i = 0; i < 12; i++) pwd += chars[Math.floor(Math.random() * chars.length)];
  return pwd;
}

function RegisterTab() {
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');
  const [created, setCreated] = useState(null);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);

  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value });
  const handleGenerate = () => setForm({ ...form, password: generatePassword() });
  const handleCopy = () => {
    navigator.clipboard.writeText(created.password);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setCreated(null);
    setSaving(true);
    try {
      await api.registerStaff(form);
      setCreated({ email: form.email, password: form.password });
      setForm(emptyForm);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      {created && (
        <div className='mt-6 max-w-lg bg-[var(--color-status-active-bg)] border border-[var(--color-status-active)] rounded-lg p-5'>
          <p className='text-sm font-medium text-[var(--color-status-active)] mb-2'>Account created for {created.email}</p>
          <p className='text-xs text-slate-600 mb-3'>
            This password is shown only once. Copy it now and share it securely with the staff member.
          </p>
          <div className='flex items-center gap-2'>
            <code className='flex-1 bg-white border border-[var(--color-border)] rounded-md px-3 py-2 text-sm font-mono'>{created.password}</code>
            <button onClick={handleCopy} className='px-3 py-2 text-xs font-medium text-white bg-[var(--color-status-active)] rounded-md hover:opacity-90'>
              {copied ? 'Copied!' : 'Copy'}
            </button>
          </div>
        </div>
      )}

      <div className='mt-6 max-w-lg bg-white border border-[var(--color-border)] rounded-lg p-6'>
        <form onSubmit={handleSubmit} className='space-y-4'>
          <div>
            <label className='block text-sm font-medium text-slate-700 mb-1'>Email</label>
            <input type='email' required value={form.email} onChange={update('email')}
              className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]' />
          </div>
          <div>
            <label className='block text-sm font-medium text-slate-700 mb-1'>Temporary password</label>
            <div className='flex gap-2'>
              <input type='text' required value={form.password} onChange={update('password')}
                className='flex-1 px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] font-mono' />
              <button type='button' onClick={handleGenerate}
                className='px-3 py-2 text-xs font-medium text-[var(--color-primary)] border border-[var(--color-border)] rounded-md hover:bg-slate-50 whitespace-nowrap'>
                Generate
              </button>
            </div>
          </div>
          <div className='grid grid-cols-2 gap-4'>
            <div>
              <label className='block text-sm font-medium text-slate-700 mb-1'>Role</label>
              <select value={form.role} onChange={update('role')}
                className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] capitalize'>
                {ROLES.map((r) => <option key={r} value={r} className='capitalize'>{r.replace('_', ' ')}</option>)}
              </select>
            </div>
            <div>
              <label className='block text-sm font-medium text-slate-700 mb-1'>Department</label>
              <select value={form.department} onChange={update('department')}
                className='w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]'>
                {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
          </div>
          {error && <div className='text-sm text-[var(--color-status-critical)] bg-[var(--color-status-critical-bg)] rounded-md px-3 py-2'>{error}</div>}
          <button type='submit' disabled={saving}
            className='w-full py-2.5 text-sm font-medium text-white bg-[var(--color-primary)] rounded-md hover:bg-[var(--color-primary-hover)] disabled:opacity-50'>
            {saving ? 'Creating account...' : 'Create staff account'}
          </button>
        </form>
      </div>
    </>
  );
}

async function userSuggestions(term) {
  const users = await api.listUsers();
  const lower = term.toLowerCase();
  return users
    .filter((u) => u.email.toLowerCase().includes(lower) || u.role.toLowerCase().includes(lower))
    .slice(0, 5)
    .map((u) => ({ id: u.id, label: u.email, sublabel: u.role.replace('_', ' ') }));
}

const TABS = [
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'register', label: 'Register Staff' },
  { key: 'directory', label: 'User Directory' },
  { key: 'audit', label: 'Audit Log' },
  { key: 'reports', label: 'Reports' },
];

export default function StaffRegister({ onNavigate }) {
  const { role } = useAuth();
  const [tab, setTab] = useState('dashboard');
  const [search, setSearch] = useState('');

  if (role !== 'sys_admin') {
    return (
      <AppShell activeModule='admin' userRole={role} onNavigate={onNavigate}>
        <div className='border border-dashed border-[var(--color-border)] rounded-lg p-10 text-center max-w-md mx-auto mt-12'>
          <p className='text-sm text-slate-500'>Only system administrators can access IT / Admin functions.</p>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      activeModule='admin'
      userRole={role}
      onNavigate={onNavigate}
      onSearch={setSearch}
      searchPlaceholder='Search staff by email or role...'
      searchSuggestions={userSuggestions}
    >
      <div className='border-b border-[var(--color-border)] flex gap-6'>
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={
              'pb-3 text-sm font-medium border-b-2 -mb-px ' +
              (tab === t.key
                ? 'border-[var(--color-primary)] text-[var(--color-primary)]'
                : 'border-transparent text-slate-500 hover:text-slate-700')
            }
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'dashboard' && <ITDashboard />}
      {tab === 'register' && <RegisterTab />}
      {tab === 'directory' && <UserDirectory search={search} />}
      {tab === 'audit' && <AuditLogViewer />}
      {tab === 'reports' && <ReportsTab />}
    </AppShell>
  );
}
