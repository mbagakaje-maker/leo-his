import { useState } from 'react';
import AppShell from '../components/AppShell';
import EncounterList from '../components/EncounterList';
import StartConsultationModal from '../components/StartConsultationModal';
import ConsultationModal from '../components/ConsultationModal';
import CriticalAlertBanner from '../components/CriticalAlertBanner';
import { useAuth } from '../context/AuthContext';

export default function Outpatient({ onNavigate }) {
  const { role } = useAuth();
  const [startOpen, setStartOpen] = useState(false);
  const [activeConsultation, setActiveConsultation] = useState(null);
  const [activePatient, setActivePatient] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [toast, setToast] = useState('');
  const [search, setSearch] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const canPractice = role === 'doctor' || role === 'clinical_officer';

  return (
    <AppShell activeModule='opd' userRole={role} onNavigate={onNavigate} onSearch={setSearch} searchPlaceholder='Filter queue by patient name...'>
      {canPractice && <CriticalAlertBanner />}

      <div className='flex items-center justify-end'>
        {canPractice && (
          <button
            onClick={() => setStartOpen(true)}
            className='px-4 py-2 text-sm font-medium text-white bg-[var(--color-primary)] rounded-md hover:bg-[var(--color-primary-hover)]'
          >
            + Start consultation
          </button>
        )}
      </div>

      {!canPractice && (
        <div className='mt-4 text-sm text-slate-500 bg-slate-100 rounded-md px-4 py-2'>
          Viewing only &mdash; consultations can be started and closed by doctors and clinical officers.
        </div>
      )}

      {toast && (
        <div className='mt-4 text-sm text-[var(--color-status-active)] bg-[var(--color-status-active-bg)] rounded-md px-4 py-2'>
          {toast}
        </div>
      )}

      <EncounterList
        refreshKey={refreshKey}
        search={search}
        onOpenConsultation={(enc, patient) => { setActiveConsultation(enc); setActivePatient(patient); }}
      />

      <StartConsultationModal
        open={startOpen}
        onClose={() => setStartOpen(false)}
        onStarted={() => { setRefreshKey((k) => k + 1); showToast('Consultation started.'); }}
      />

      <ConsultationModal
        encounter={activeConsultation}
        patient={activePatient}
        onClose={() => setActiveConsultation(null)}
        onCompleted={() => { setRefreshKey((k) => k + 1); showToast('Consultation completed and diagnosis recorded.'); }}
      />
    </AppShell>
  );
}
