import { useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';

export default function Login() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await api.login(email, password);
      login(data.access_token, data.role);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className='min-h-screen flex'>
      <div className='hidden lg:flex lg:w-1/2 bg-[var(--color-primary)] flex-col justify-between p-12 text-white'>
        <div>
          <div className='flex items-center gap-2'>
            <div className='w-9 h-9 rounded-md bg-white/15 flex items-center justify-center font-semibold'>L</div>
            <span className='text-lg font-semibold'>Leo HIS</span>
          </div>
        </div>
        <div>
          <h1 className='text-3xl font-semibold leading-snug mb-3'>Smart Health Information System</h1>
          <p className='text-sm text-white/80 max-w-sm'>
            Unified clinical care, financial intelligence, and supply chain management
            for UST Medical Center, with AI-assisted decision support grounded in
            clinical guidelines.
          </p>
        </div>
        <p className='text-xs text-white/60'>UST Medical Center &middot; Leo Platform</p>
      </div>

      <div className='flex-1 flex items-center justify-center bg-[var(--color-bg)] p-6'>
        <div className='w-full max-w-sm'>
          <h2 className='text-xl font-semibold text-[var(--color-ink)] mb-1'>Sign in</h2>
          <p className='text-sm text-slate-600 mb-6'>Enter your credentials to access the platform</p>

          <form onSubmit={handleSubmit} className='space-y-4'>
            <div>
              <label className='block text-sm font-medium text-slate-700 mb-1'>Email</label>
              <input
                type='email'
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoFocus
                className='w-full px-3 py-2.5 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] bg-white'
              />
            </div>
            <div>
              <label className='block text-sm font-medium text-slate-700 mb-1'>Password</label>
              <input
                type='password'
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className='w-full px-3 py-2.5 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] bg-white'
              />
            </div>

            {error && (
              <div className='text-sm text-[var(--color-status-critical)] bg-[var(--color-status-critical-bg)] rounded-md px-3 py-2'>
                {error}
              </div>
            )}

            <button
              type='submit'
              disabled={loading}
              className='w-full py-2.5 text-sm font-medium text-white bg-[var(--color-primary)] rounded-md hover:bg-[var(--color-primary-hover)] disabled:opacity-50 transition-colors'
            >
              {loading ? 'Signing in...' : 'Sign in'}
            </button>
          </form>

          <p className='text-xs text-slate-400 mt-8'>
            Access is provisioned by your IT administrator. Contact them if you need an account.
          </p>
        </div>
      </div>
    </div>
  );
}
