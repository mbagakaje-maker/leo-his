import { useState } from 'react';
import { api } from '../lib/api';

const PERIODS = [
  { key: 'daily', label: 'Daily', description: "Today's reception activity" },
  { key: 'weekly', label: 'Weekly', description: 'Current week, Monday through today' },
  { key: 'monthly', label: 'Monthly', description: 'Current calendar month to date' },
  { key: 'yearly', label: 'Annual', description: 'Current calendar year to date' },
];

export default function ReceptionReportsTab() {
  const [downloading, setDownloading] = useState(null);
  const [error, setError] = useState('');

  const handleDownload = async (period) => {
    setError('');
    setDownloading(period);
    try {
      await api.downloadReceptionReport(period);
    } catch (err) {
      setError(err.message);
    } finally {
      setDownloading(null);
    }
  };

  return (
    <div className='mt-6'>
      <div className='bg-white border border-[var(--color-border)] rounded-lg p-5 mb-6'>
        <p className='text-sm text-slate-600'>
          Generate a PDF report of reception activity &mdash; appointment volume, check-in and no-show rates,
          department distribution, and new patient registrations &mdash; with charts and plain-language
          insights for operational review.
        </p>
      </div>

      {error && (
        <div className='mb-4 text-sm text-[var(--color-status-critical)] bg-[var(--color-status-critical-bg)] rounded-md px-3 py-2'>
          {error}
        </div>
      )}

      <div className='grid grid-cols-2 gap-4'>
        {PERIODS.map((p) => (
          <div key={p.key} className='bg-white border border-[var(--color-border)] rounded-lg p-5 flex items-center justify-between'>
            <div>
              <p className='text-sm font-medium text-[var(--color-ink)]'>{p.label} Report</p>
              <p className='text-xs text-slate-500 mt-1'>{p.description}</p>
            </div>
            <button
              onClick={() => handleDownload(p.key)}
              disabled={downloading === p.key}
              className='px-4 py-2 text-sm font-medium text-white bg-[var(--color-primary)] rounded-md hover:bg-[var(--color-primary-hover)] disabled:opacity-50 whitespace-nowrap'
            >
              {downloading === p.key ? 'Generating...' : 'Download PDF'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
