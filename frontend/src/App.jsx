import { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import Login from './pages/Login';
import Reception from './pages/Reception';
import StaffRegister from './pages/StaffRegister';
import Settings from './pages/Settings';

const PAGES = {
  reception: Reception,
  admin: StaffRegister,
  settings: Settings,
};

function AppContent() {
  const { role } = useAuth();
  const [page, setPage] = useState('reception');

  if (!role) return <Login />;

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
