import { useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { api } from '../lib/api';

const PERIODS = [
  { key: 'daily', label: 'Daily' },
  { key: 'weekly', label: 'Weekly' },
  { key: 'monthly', label: 'Monthly' },
  { key: 'annual', label: 'Annual' },
];

const money = (v) => 'TZS ' + Number(v || 0).toLocaleString();

function KpiCard({ label, value, tone = 'default' }) {
  const toneClass = {
    default: 'text-[var(--color-ink)]',
    active: 'text-[var(--color-status-active)]',
    pending: 'text-[var(--color-status-pending)]',
    critical: 'text-[var(--color-status-critical)]',
  }[tone];
  return (
    <div className='bg-white border border-[var(--color-border)] rounded-lg p-4'>
      <p className='text-xs font-medium text-slate-500 uppercase tracking-wide mb-2'>{label}</p>
      <p className={'text-lg font-semibold ' + toneClass}>{value}</p>
    </div>
  );
}

export default function FinanceReportsTab() {
  const [period, setPeriod] = useState('monthly');
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    setLoading(true);
    setError('');
    api.financeSummary(period)
      .then(setSummary)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [period]);

  const handleDownload = async () => {
    setDownloading(true);
    setError('');
    try {
      await api.downloadFinanceReport(period);
    } catch (err) {
      setError(err.message);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className='mt-6 space-y-6'>
      <div className='flex items-center justify-between'>
        <div className='flex gap-1 bg-slate-100 rounded-md p-1'>
          {PERIODS.map((p) => (
            <button key={p.key} onClick={() => setPeriod(p.key)}
              className={'px-3 py-1.5 text-xs font-medium rounded ' + (period === p.key ? 'bg-white text-[var(--color-primary)] shadow-sm' : 'text-slate-500 hover:text-slate-700')}>
              {p.label}
            </button>
          ))}
        </div>
        <button onClick={handleDownload} disabled={downloading || loading}
          className='px-4 py-2 text-sm font-medium text-white bg-[var(--color-primary)] rounded-md hover:bg-[var(--color-primary-hover)] disabled:opacity-50'>
          {downloading ? 'Generating PDF...' : 'Download PDF report'}
        </button>
      </div>

      {error && <p className='text-sm text-[var(--color-status-critical)]'>{error}</p>}

      {loading || !summary ? (
        <p className='text-sm text-slate-500'>Loading report...</p>
      ) : (
        <>
          <p className='text-sm font-medium text-[var(--color-ink)]'>{summary.label}</p>

          <div className='grid grid-cols-3 gap-4'>
            <KpiCard label='Billed' value={money(summary.billed)} />
            <KpiCard label='Collected' value={money(summary.collected)} tone='active' />
            <KpiCard label='Expenses' value={money(summary.expenses)} tone='pending' />
            <KpiCard label='Net cash position' value={money(summary.net)} tone={summary.net >= 0 ? 'active' : 'critical'} />
            <KpiCard label='Outstanding (all time)' value={money(summary.outstanding_total)} tone='pending' />
            <KpiCard label='Claims awaiting payment' value={money(summary.pending_claims)} />
          </div>

          <div className='bg-white border border-[var(--color-border)] rounded-lg p-5'>
            <p className='text-sm font-medium text-[var(--color-ink)] mb-3'>Insights</p>
            <ul className='space-y-2'>
              {summary.insights.map((text, i) => (
                <li key={i} className='text-sm text-slate-600 flex gap-2'>
                  <span className='text-[var(--color-primary)]'>&bull;</span>
                  <span>{text}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className='bg-white border border-[var(--color-border)] rounded-lg p-5'>
            <p className='text-sm font-medium text-[var(--color-ink)] mb-1'>Revenue by department</p>
            <p className='text-xs text-slate-500 mb-4'>Billed = invoice lines issued in this period, before tax. Collected = amount paid to date on those invoices, allocated across lines proportionally.</p>
            {summary.by_department.length === 0 ? (
              <p className='text-xs text-slate-400'>No invoices were issued in this period.</p>
            ) : (
              <>
                <ResponsiveContainer width='100%' height={240}>
                  <BarChart data={summary.by_department}>
                    <CartesianGrid strokeDasharray='3 3' stroke='#E2E8F0' />
                    <XAxis dataKey='department' tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => Number(v).toLocaleString()} />
                    <Tooltip formatter={(v) => money(v)} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey='billed' name='Billed' fill='#1D4E89' radius={[4, 4, 0, 0]} />
                    <Bar dataKey='collected' name='Collected to date' fill='#059669' radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
                <table className='w-full text-sm mt-4'>
                  <thead>
                    <tr className='text-left text-xs text-slate-500 uppercase border-b border-[var(--color-border)]'>
                      <th className='py-2'>Department</th>
                      <th className='py-2 text-right'>Billed</th>
                      <th className='py-2 text-right'>Collected to date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.by_department.map((r) => (
                      <tr key={r.department} className='border-b border-[var(--color-border)] last:border-0'>
                        <td className='py-2 text-slate-700'>{r.department}</td>
                        <td className='py-2 text-right text-slate-600'>{money(r.billed)}</td>
                        <td className='py-2 text-right text-slate-600'>{money(r.collected)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
          </div>

          <div className='grid grid-cols-2 gap-6'>
            <div className='bg-white border border-[var(--color-border)] rounded-lg p-5'>
              <p className='text-sm font-medium text-[var(--color-ink)] mb-4'>Expenses by category</p>
              {summary.expenses_by_category.length === 0 ? (
                <p className='text-xs text-slate-400'>No expenses recorded in this period.</p>
              ) : (
                <ResponsiveContainer width='100%' height={220}>
                  <BarChart data={summary.expenses_by_category} layout='vertical' margin={{ left: 30 }}>
                    <CartesianGrid strokeDasharray='3 3' stroke='#E2E8F0' />
                    <XAxis type='number' tick={{ fontSize: 11 }} tickFormatter={(v) => Number(v).toLocaleString()} />
                    <YAxis type='category' dataKey='category' tick={{ fontSize: 11 }} width={110} />
                    <Tooltip formatter={(v) => money(v)} />
                    <Bar dataKey='amount' name='Amount' fill='#D97706' radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>

            <div className='bg-white border border-[var(--color-border)] rounded-lg p-5'>
              <p className='text-sm font-medium text-[var(--color-ink)] mb-4'>Collections and claims</p>
              <p className='text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2'>By payment method</p>
              {summary.by_method.length === 0 ? (
                <p className='text-xs text-slate-400 mb-4'>No payments recorded in this period.</p>
              ) : (
                <div className='space-y-1 mb-4'>
                  {summary.by_method.map((m) => (
                    <div key={m.method} className='flex justify-between text-sm'>
                      <span className='text-slate-600 capitalize'>{m.method}</span>
                      <span className='text-slate-700'>{money(m.amount)}</span>
                    </div>
                  ))}
                </div>
              )}
              <p className='text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2'>Claims submitted in period</p>
              <div className='space-y-1'>
                {['submitted', 'approved', 'paid', 'rejected'].map((s) => (
                  <div key={s} className='flex justify-between text-sm'>
                    <span className='text-slate-600 capitalize'>{s} ({summary.claims[s].count})</span>
                    <span className='text-slate-700'>{money(summary.claims[s].amount)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <p className='text-xs text-slate-400'>Figures are cash-basis. Net cash position is collections minus recorded expenses, not an accounting profit.</p>
        </>
      )}
    </div>
  );
}
