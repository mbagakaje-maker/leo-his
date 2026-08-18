import { AuthProvider, useAuth } from './context/AuthContext';
import Login from './pages/Login';
import Reception from './pages/Reception';

function AppContent() {
  const { role } = useAuth();
  return role ? <Reception /> : <Login />;
}

function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}

export default App;
