import { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import Login from './pages/Login';
import Reception from './pages/Reception';
import StaffRegister from './pages/StaffRegister';
import Settings from './pages/Settings';
import Outpatient from './pages/Outpatient';
import Pharmacy from './pages/Pharmacy';
import Laboratory from './pages/Laboratory';
import Inpatient from './pages/Inpatient';
import Radiology from './pages/Radiology';
import Accounts from './pages/Accounts';
import SupplyChain from './pages/SupplyChain';
import HumanResources from './pages/HumanResources';

const PAGES = {
  reception: Reception,
  admin: StaffRegister,
  settings: Settings,
  opd: Outpatient,
  pharmacy: Pharmacy,
  lab: Laboratory,
  ipd: Inpatient,
  radiology: Radiology,
  accounts: Accounts,
  supplychain: SupplyChain,
  supply: SupplyChain,
  supply_chain: SupplyChain,
  'supply-chain': SupplyChain,
  hr: HumanResources,
  humanresources: HumanResources,
  human_resources: HumanResources,
  'human-resources': HumanResources,
};

const DEFAULT_LANDING = {
  sys_admin: 'admin',
  sys_support: 'admin',
  doctor: 'reception',
  clinical_officer: 'opd',
  nurse: 'opd',
  labtech: 'lab',
  radiologist: 'radiology',
  pharmacist: 'pharmacy',
  physiotherapist: 'opd',
  management: 'reception',
  accounts: 'accounts',
  reception: 'reception',
  hr: 'hr',
  supplychain: 'supplychain',
};

function AppContent() {
  const { role } = useAuth();
  const [page, setPage] = useState(null);

  useEffect(() => {
    if (role && !page) {
      setPage(DEFAULT_LANDING[role] || 'reception');
    }
  }, [role]);

  if (!role) return <Login />;
  if (!page) return null;

  const Page = PAGES[page] || Reception;
  return <Page onNavigate={setPage} />;
}

function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}

export default App;
