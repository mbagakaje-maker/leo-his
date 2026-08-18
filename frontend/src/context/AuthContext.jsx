import { createContext, useContext, useState } from 'react';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [role, setRole] = useState(localStorage.getItem('leo_role'));

  const login = (token, userRole) => {
    localStorage.setItem('leo_token', token);
    localStorage.setItem('leo_role', userRole);
    setRole(userRole);
  };

  const logout = () => {
    localStorage.removeItem('leo_token');
    localStorage.removeItem('leo_role');
    setRole(null);
  };

  return (
    <AuthContext.Provider value={{ role, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
