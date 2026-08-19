import { useState, useRef, useEffect } from 'react';
import {
  Users, Stethoscope, BedDouble, FlaskConical, ScanLine, Pill,
  Wallet, Boxes, UserCog, ShieldCheck, BarChart3, Settings, Search,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';

const NAV_ITEMS = [
  { key: 'reception', label: 'Reception', icon: Users },
  { key: 'opd', label: 'Outpatient', icon: Stethoscope },
  { key: 'ipd', label: 'Inpatient', icon: BedDouble },
  { key: 'lab', label: 'Laboratory', icon: FlaskConical },
  { key: 'radiology', label: 'Radiology', icon: ScanLine },
  { key: 'pharmacy', label: 'Pharmacy', icon: Pill },
  { key: 'accounts', label: 'Accounts', icon: Wallet },
  { key: 'supply', label: 'Supply Chain', icon: Boxes },
  { key: 'hr', label: 'Human Resources', icon: UserCog },
  { key: 'admin', label: 'IT / Admin', icon: ShieldCheck },
  { key: 'management', label: 'Management', icon: BarChart3 },
];

const ALL_MODULES = NAV_ITEMS.map((i) => i.key);

const ROLE_MODULES = {
  sys_admin: ALL_MODULES,
  sys_support: ALL_MODULES,
  management: ALL_MODULES,
  doctor: ['reception', 'opd', 'ipd', 'lab', 'radiology', 'pharmacy'],
  clinical_officer: ['opd', 'ipd'],
  nurse: ['opd', 'ipd', 'pharmacy'],
  labtech: ['lab'],
  radiologist: ['radiology'],
  pharmacist: ['pharmacy', 'supply'],
  physiotherapist: ['opd', 'ipd'],
  accounts: ['accounts'],
  reception: ['reception'],
  hr: ['hr'],
  supplychain: ['supply'],
};

async function defaultPatientSuggestions(term) {
  const data = await api.listPatients(term);
  return data.slice(0, 5).map((p) => ({
    id: p.id,
    label: p.first_name + ' ' + p.last_name,
    sublabel: 'MRN ' + p.id.slice(0, 8),
  }));
}

export default function AppShell({
  children,
  activeModule = 'reception',
  userRole = 'reception',
  onSearch,
  onNavigate,
  searchPlaceholder = 'Search by name or MRN...',
  searchSuggestions = defaultPatientSuggestions,
}) {
  const { logout } = useAuth();
  const [value, setValue] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const searchRef = useRef(null);

  const allowedModules = ROLE_MODULES[userRole] || ALL_MODULES;
  const visibleNavItems = NAV_ITEMS.filter((item) => allowedModules.includes(item.key));

  useEffect(() => {
    function handleClickOutside(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
      if (searchRef.current && !searchRef.current.contains(e.target)) setShowSuggestions(false);
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    setValue('');
    setSuggestions([]);
    if (onSearch) onSearch('');
  }, [activeModule]);

  useEffect(() => {
    if (value.trim().length < 2) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(() => {
      searchSuggestions(value).then((results) => {
        setSuggestions(results);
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

  const handleSuggestionClick = (item) => {
    setValue(item.label);
    commitSearch(item.label);
  };

  return (
    <div className='flex h-screen bg-[var(--color-bg)]'>
      <aside className='w-60 bg-white border-r border-[var(--color-border)] flex flex-col'>
        <div className='h-16 flex items-center px-6 border-b border-[var(--color-border)]'>
          <span className='text-lg font-semibold text-[var(--color-primary)]'>Leo HIS</span>
        </div>

        <nav className='flex-1 overflow-y-auto py-4'>
          {visibleNavItems.map((item) => {
            const isActive = item.key === activeModule;
            const Icon = item.icon;
            const linkClass = 'w-full flex items-center gap-3 text-left px-6 py-2.5 text-sm font-medium border-l-2 ' +
              (isActive
                ? 'border-[var(--color-primary)] text-[var(--color-primary)] bg-blue-50'
                : 'border-transparent text-slate-600 hover:bg-slate-50');
            return (
              <button key={item.key} onClick={() => onNavigate && onNavigate(item.key)} className={linkClass}>
                <Icon size={16} strokeWidth={2} />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className='border-t border-[var(--color-border)] py-2'>
          <button
            onClick={() => onNavigate && onNavigate('settings')}
            className={
              'w-full flex items-center gap-3 text-left px-6 py-2.5 text-sm font-medium border-l-2 ' +
              (activeModule === 'settings'
                ? 'border-[var(--color-primary)] text-[var(--color-primary)] bg-blue-50'
                : 'border-transparent text-slate-600 hover:bg-slate-50')
            }
          >
            <Settings size={16} strokeWidth={2} />
            Settings
          </button>
        </div>
      </aside>

      <div className='flex-1 flex flex-col overflow-hidden'>
        <header className='h-16 bg-white border-b border-[var(--color-border)] flex items-center justify-between px-6'>
          <div className='relative w-96' ref={searchRef}>
            <div className='flex items-center border border-[var(--color-border)] rounded-md overflow-hidden focus-within:ring-2 focus-within:ring-[var(--color-primary)]'>
              <input
                type='text'
                placeholder={searchPlaceholder}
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
                <Search size={16} strokeWidth={2} />
              </button>
            </div>

            {showSuggestions && suggestions.length > 0 && (
              <div className='absolute top-full left-0 right-0 mt-1 bg-white border border-[var(--color-border)] rounded-md shadow-lg z-10 overflow-hidden'>
                {suggestions.map((item) => (
                  <button
                    key={item.id}
                    type='button'
                    onClick={() => handleSuggestionClick(item)}
                    className='w-full flex items-center justify-between px-3 py-2 text-sm text-left hover:bg-slate-50 border-b border-[var(--color-border)] last:border-0'
                  >
                    <span className='font-medium text-[var(--color-ink)]'>{item.label}</span>
                    <span className='text-xs text-slate-400'>{item.sublabel}</span>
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
