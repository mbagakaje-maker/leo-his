import { useState } from 'react';
import AppShell from '../components/AppShell';
import WardOccupancy from '../components/WardOccupancy';
import ActiveAdmissions from '../components/ActiveAdmissions';
import AdmitPatientModal from '../components/AdmitPatientModal';
import AdmissionDetailModal from '../components/AdmissionDetailModal';
import { useAuth } from '../context/AuthContext';

const TABS = [
  { key: 'admissions', label: 'Active Admissions' },
  { key: 'wards', label: 'Ward Occupancy' },
];

export default function Inpatient({ onNavigate }) {
  const { role } = useAuth();
  const [tab, setTab] = useState('admissions');
  const [admitOpen, setAdmitOpen] = useState(false);
  const [managing, setManaging] = useState(null);
  const [managingPatient, setManagingPatient] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [toast, setToast] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const canAdmit = role === 'doctor' || role === 'clinical_officer';

  return (
    <AppShell activeModule='ipd' userRole={role} onNavigate={onNavigate}>
      <div className='flex items-center justify-between'>
        <div className='flex gap-6 border-b border-[var(--color-border)] -mb-px'>
          {TABS.map((t) => (
            <button key={t.key} onClick={() => setTab(t.key)}
              className={'pb-3 text-sm font-medium border-b-2 ' + (tab === t.key ? 'border-[var(--color-primary)] text-[var(--color-primary)]' : 'border-transparent text-slate-500 hover:text-slate-700')}>
              {t.label}
            </button>
          ))}
        </div>
        {canAdmit && tab === 'admissions' && (
          <button onClick={() => setAdmitOpen(true)}
            className='px-4 py-2 text-sm font-medium text-white bg-[var(--color-primary)] rounded-md hover:bg-[var(--color-primary-hover)]'>
            + Admit patient
          </button>
        )}
      </div>

      {toast && (
        <div className='mt-4 text-sm text-[var(--color-status-active)] bg-[var(--color-status-active-bg)] rounded-md px-4 py-2'>
          {toast}
        </div>
      )}

      {tab === 'admissions' && (
        <ActiveAdmissions refreshKey={refreshKey} onManage={(a, p) => { setManaging(a); setManagingPatient(p); }} />
      )}
      {tab === 'wards' && <WardOccupancy refreshKey={refreshKey} />}

      <AdmitPatientModal
        open={admitOpen}
        onClose={() => setAdmitOpen(false)}
        onAdmitted={() => { setRefreshKey((k) => k + 1); showToast('Patient admitted successfully.'); }}
      />

      <AdmissionDetailModal
        admission={managing}
        patient={managingPatient}
        onClose={() => setManaging(null)}
        onDischarged={() => { setRefreshKey((k) => k + 1); showToast('Patient discharged. Bed is now available.'); }}
        onTransferred={() => { setRefreshKey((k) => k + 1); showToast('Patient transferred to new bed.'); }}
      />
    </AppShell>
  );
}
