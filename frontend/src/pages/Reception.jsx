import { useState } from 'react';
import AppShell from '../components/AppShell';
import PatientList from '../components/PatientList';
import AddPatientPanel from '../components/AddPatientPanel';
import BookAppointmentModal from '../components/BookAppointmentModal';
import { useAuth } from '../context/AuthContext';

export default function Reception({ onNavigate }) {
  const { role } = useAuth();
  const [panelOpen, setPanelOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [bookingPatient, setBookingPatient] = useState(null);
  const [toast, setToast] = useState('');

  const showToast = (message) => {
    setToast(message);
    setTimeout(() => setToast(''), 3000);
  };

  return (
    <AppShell activeModule='reception' userRole={role} onSearch={setSearch} onNavigate={onNavigate}>
      <div className='flex items-center justify-between'>
        <div>
          <h1 className='text-2xl font-semibold text-[var(--color-ink)]'>Reception</h1>
          <p className='text-sm text-slate-600 mt-1'>Patient registration and check-in</p>
        </div>
        <button
          onClick={() => setPanelOpen(true)}
          className='px-4 py-2 text-sm font-medium text-white bg-[var(--color-primary)] rounded-md hover:bg-[var(--color-primary-hover)]'
        >
          + Register patient
        </button>
      </div>

      {toast && (
        <div className='mt-4 text-sm text-[var(--color-status-active)] bg-[var(--color-status-active-bg)] rounded-md px-4 py-2'>
          {toast}
        </div>
      )}

      <PatientList search={search} refreshKey={refreshKey} onBook={setBookingPatient} />

      <AddPatientPanel
        open={panelOpen}
        onClose={() => setPanelOpen(false)}
        onCreated={() => { setRefreshKey((k) => k + 1); showToast('Patient registered successfully.'); }}
      />

      <BookAppointmentModal
        patient={bookingPatient}
        onClose={() => setBookingPatient(null)}
        onBooked={() => showToast('Appointment booked successfully.')}
      />
    </AppShell>
  );
}
