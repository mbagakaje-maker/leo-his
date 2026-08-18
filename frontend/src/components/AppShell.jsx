import { useState, useRef, useEffect } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';

const NAV_ITEMS = [
  { key: 'reception', label: 'Reception' },
  { key: 'opd', label: 'Outpatient' },
  { key: 'ipd', label: 'Inpatient' },
  { key: 'lab', label: 'Laboratory' },
  { key: 'radiology', label: 'Radiology' },
  { key: 'pharmacy', label: 'Pharmacy' },
  { key: 'accounts', label: 'Accounts' },
  { key: 'supply', label: 'Supply Chain' },
  { key: 'hr', label: 'Human Resources' },
  { key: 'admin', label: 'IT / Admin' },
  { key: 'management', label: 'Management' },
];

function SearchIcon() {
  return (
    <svg width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2'>
      <circle cx='11' cy='11' r='7' />
      <line x1='21' y1='21' x2='16.65' y2='16.65' />
    </svg>
  );
}

export default function AppShell({ children, activeModule = 'reception', userRole = 'reception', onSearch }) {
  const { logout } = useAuth();
  const [value, setValue] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const searchRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
      if (searchRef.current && !searchRef.current.contains(e.target)) setShowSuggestions(false);
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (value.trim().length < 2) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(() => {
      api.listPatients(value).then((data) => {
        setSuggestions(data.slice(0, 5));
        setShowSuggestions(true);
      }).catch(() => setSuggestions([]));
    }, 250);
    return () => clearTimeout(timer);
  }, [value]);

  const commitSearch = (term) => {
    setShowSuggestions(false);
    if (onSearch) onSearch(term);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') commitSearch(value);
  };

  const handleSuggestionClick = (patient) => {
    const fullName = patient.first_name + ' ' + patient.last_name;
    setValue(fullName);
    commitSearch(fullName);
  };

  return (
    <div className='flex h-screen bg-[var(--color-bg)]'>
      <aside className='w-60 bg-white border-r border-[var(--color-border)] flex flex-col'>
        <div className='h-16 flex items-center px-6 border-b border-[var(--color-border)]'>
          <span className='text-lg font-semibold text-[var(--color-primary)]'>Leo HIS</span>
        </div>
        <nav className='flex-1 overflow-y-auto py-4'>
          {NAV_ITEMS.map((item) => {
            const isActive = item.key === activeModule;
            const linkClass = 'block px-6 py-2.5 text-sm font-medium border-l-2 ' +
              (isActive
                ? 'border-[var(--color-primary)] text-[var(--color-primary)] bg-blue-50'
                : 'border-transparent text-slate-600 hover:bg-slate-50');
            return (
              <a key={item.key} href='#' className={linkClass}>
                {item.label}
              </a>
            );
          })}
        </nav>
      </aside>

      <div className='flex-1 flex flex-col overflow-hidden'>
        <header className='h-16 bg-white border-b border-[var(--color-border)] flex items-center justify-between px-6'>
          <div className='relative w-96' ref={searchRef}>
            <div className='flex items-center border border-[var(--color-border)] rounded-md overflow-hidden focus-within:ring-2 focus-within:ring-[var(--color-primary)]'>
              <input
                type='text'
                placeholder='Search by name or MRN...'
                value={value}
                onChange={(e) => setValue(e.target.value)}
                onKeyDown={handleKeyDown}
                onFocus={() => value.trim().length >= 2 && setShowSuggestions(true)}
                className='flex-1 px-3 py-2 text-sm focus:outline-none'
              />
              <button
                type='button'
                onClick={() => commitSearch(value)}
                aria-label='Search'
                className='px-3 py-2 text-slate-400 hover:text-[var(--color-primary)] border-l border-[var(--color-border)]'
              >
                <SearchIcon />
              </button>
            </div>

            {showSuggestions && suggestions.length > 0 && (
              <div className='absolute top-full left-0 right-0 mt-1 bg-white border border-[var(--color-border)] rounded-md shadow-lg z-10 overflow-hidden'>
                {suggestions.map((p) => (
                  <button
                    key={p.id}
                    type='button'
                    onClick={() => handleSuggestionClick(p)}
                    className='w-full flex items-center justify-between px-3 py-2 text-sm text-left hover:bg-slate-50 border-b border-[var(--color-border)] last:border-0'
                  >
                    <span className='font-medium text-[var(--color-ink)]'>{p.first_name} {p.last_name}</span>
                    <span className='text-xs text-slate-400'>MRN {p.id.slice(0, 8)}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className='relative' ref={menuRef}>
            <button
              onClick={() => setMenuOpen((o) => !o)}
              className='flex items-center gap-3 px-2 py-1.5 rounded-md hover:bg-slate-50'
            >
              <span className='text-sm text-slate-600 capitalize'>{userRole}</span>
              <div className='w-8 h-8 rounded-full bg-[var(--color-primary)] text-white flex items-center justify-center text-sm font-medium'>
                {userRole.charAt(0).toUpperCase()}
              </div>
            </button>

            {menuOpen && (
              <div className='absolute right-0 top-full mt-1 w-44 bg-white border border-[var(--color-border)] rounded-md shadow-lg overflow-hidden z-10'>
                <div className='px-4 py-2 text-xs text-slate-400 border-b border-[var(--color-border)]'>
                  Signed in as <span className='capitalize font-medium text-slate-600'>{userRole}</span>
                </div>
                <button
                  onClick={logout}
                  className='w-full text-left px-4 py-2 text-sm text-[var(--color-status-critical)] hover:bg-red-50'
                >
                  Sign out
                </button>
              </div>
            )}
          </div>
        </header>

        <main className='flex-1 overflow-y-auto p-6'>
          {children}
        </main>
      </div>
    </div>
  );
}
