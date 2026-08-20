import { useState } from 'react';
import AppShell from '../components/AppShell';
import ReceptionDashboard from '../components/ReceptionDashboard';
import PatientList from '../components/PatientList';
import AddPatientPanel from '../components/AddPatientPanel';
import BookAppointmentModal from '../components/BookAppointmentModal';
import AppointmentsList from '../components/AppointmentsList';
import ReceptionReportsTab from '../components/ReceptionReportsTab';
import { useAuth } from '../context/AuthContext';

const TABS = [
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'patients', label: 'Patients' },
  { key: 'appointments', label: 'Appointments' },
  { key: 'reports', label: 'Reports' },
];

export default function Reception({ onNavigate }) {
  const { role } = useAuth();
  const [tab, setTab] = useState('dashboard');
  const [panelOpen, setPanelOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [apptRefreshKey, setApptRefreshKey] = useState(0);
  const [bookingPatient, setBookingPatient] = useState(null);
  const [toast, setToast] = useState('');

  const showToast = (message) => {
    setToast(message);
    setTimeout(() => setToast(''), 3000);
  };

  return (
    <AppShell activeModule='reception' userRole={role} onSearch={setSearch} onNavigate={onNavigate}>
      <div className='flex items-center justify-between'>
        <div className='flex gap-6 border-b border-[var(--color-border)] -mb-px'>
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={'pb-3 text-sm font-medium border-b-2 ' + (tab === t.key ? 'border-[var(--color-primary)] text-[var(--color-primary)]' : 'border-transparent text-slate-500 hover:text-slate-700')}
            >
              {t.label}
            </button>
          ))}
        </div>
        {tab === 'patients' && (
          <button
            onClick={() => setPanelOpen(true)}
            className='px-4 py-2 text-sm font-medium text-white bg-[var(--color-primary)] rounded-md hover:bg-[var(--color-primary-hover)]'
          >
            + Register patient
          </button>
        )}
      </div>

      {toast && (
        <div className='mt-4 text-sm text-[var(--color-status-active)] bg-[var(--color-status-active-bg)] rounded-md px-4 py-2'>
          {toast}
        </div>
      )}

      {tab === 'dashboard' && <ReceptionDashboard />}
      {tab === 'patients' && <PatientList search={search} refreshKey={refreshKey} onBook={setBookingPatient} />}
      {tab === 'appointments' && (
        <AppointmentsList
          refreshKey={apptRefreshKey}
          onCheckedIn={() => showToast('Patient checked in and added to the Outpatient queue.')}
          onChanged={() => setApptRefreshKey((k) => k + 1)}
        />
      )}
      {tab === 'reports' && <ReceptionReportsTab />}

      <AddPatientPanel
        open={panelOpen}
        onClose={() => setPanelOpen(false)}
        onCreated={() => { setRefreshKey((k) => k + 1); showToast('Patient registered successfully.'); }}
      />

      <BookAppointmentModal
        patient={bookingPatient}
        onClose={() => setBookingPatient(null)}
        onBooked={() => { setApptRefreshKey((k) => k + 1); showToast('Appointment booked successfully.'); }}
      />
    </AppShell>
  );
}
