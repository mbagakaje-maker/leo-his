import { useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { hrApi } from '../lib/hrApi';
import { formatDate } from '../lib/supplyUtils';

const TONES = {
  active: 'text-[var(--color-status-active)]',
  pending: 'text-[var(--color-status-pending)]',
  critical: 'text-[var(--color-status-critical)]',
};

function Kpi({ label, value, tone }) {
  return (
    <div className='bg-white border border-[var(--color-border)] rounded-lg p-4'>
      <p className='text-xs font-medium text-slate-500 uppercase tracking-wide mb-2'>{label}</p>
      <p className={'text-xl font-semibold ' + (TONES[tone] || 'text-[var(--color-ink)]')}>{value}</p>
    </div>
  );
}

function AlertBox({ title, tone, children }) {
  const cls = tone === 'critical'
    ? 'bg-[var(--color-status-critical-bg)] text-[var(--color-status-critical)]'
    : tone === 'warning'
      ? 'bg-[var(--color-status-pending-bg)] text-[var(--color-status-pending)]'
      : 'bg-slate-100 text-slate-600';
  return (
    <div className={'rounded-md px-3 py-2 text-xs ' + cls}>
      <p className='font-semibold mb-1'>{title}</p>
      {children}
    </div>
  );
}

function Chart({ title, data, color }) {
  return (
    <div className='bg-white border border-[var(--color-border)] rounded-lg p-5'>
      <p className='text-sm font-medium text-[var(--color-ink)] mb-4'>{title}</p>
      {data.length === 0 ? (
        <p className='text-xs text-slate-400'>No staff records yet.</p>
      ) : (
        <ResponsiveContainer width='100%' height={220}>
          <BarChart data={data} layout='vertical' margin={{ left: 30 }}>
            <CartesianGrid strokeDasharray='3 3' stroke='#E2E8F0' />
            <XAxis type='number' allowDecimals={false} tick={{ fontSize: 11 }} />
            <YAxis type='category' dataKey='name' tick={{ fontSize: 11 }} width={130} />
            <Tooltip />
            <Bar dataKey='count' fill={color} radius={[0, 4, 4, 0]} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}

export default function HrDashboard({ refreshKey }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setError('');
    hrApi.dashboard().then(setData).catch((e) => setError(e.message));
  }, [refreshKey]);

  if (error) return <p className='text-sm text-[var(--color-status-critical)] mt-6'>{error}</p>;
  if (!data) return <p className='text-sm text-slate-500 mt-6'>Loading dashboard...</p>;

  const lic = data.licences;
  const hasAlerts = lic.expired.length || lic.expiring.length || lic.missing.length || data.contracts_ending.length
    || data.probation_ending.length || data.unlinked_accounts || data.pending_leave;

  return (
    <div className='mt-6 space-y-6'>
      <div className='grid grid-cols-4 gap-4'>
        <Kpi label='Headcount' value={data.headcount} />
        <Kpi label='Active / suspended' value={data.active + ' / ' + data.suspended} />
        <Kpi label='New hires (90 days)' value={data.new_hires_90d} />
        <Kpi label='Turnover (12 months)' value={data.turnover_12m_pct + '%'} tone={data.turnover_12m_pct > 15 ? 'critical' : undefined} />
        <Kpi label='On leave today' value={data.on_leave_today.length} />
        <Kpi label='Absent today' value={data.absent_today} tone={data.absent_today ? 'pending' : undefined} />
        <Kpi label='Attendance rate (7 days)' value={data.attendance_7d_rate_pct === null ? '-' : data.attendance_7d_rate_pct + '%'} />
        <Kpi label='Leave awaiting decision' value={data.pending_leave} tone={data.pending_leave ? 'pending' : undefined} />
      </div>

      <div className='grid grid-cols-2 gap-6'>
        <div className='bg-white border border-[var(--color-border)] rounded-lg p-5'>
          <p className='text-sm font-medium text-[var(--color-ink)] mb-4'>Compliance alerts</p>
          {!hasAlerts ? (
            <p className='text-xs text-slate-400'>Nothing needs attention.</p>
          ) : (
            <div className='space-y-2'>
              {lic.expired.length > 0 && (
                <AlertBox title={lic.expired.length + ' expired practising licence(s). Blocked from clinical rosters.'} tone='critical'>
                  {lic.expired.map((x) => <p key={x.name}>{x.name} (expired {formatDate(x.expires_on)})</p>)}
                </AlertBox>
              )}
              {lic.expiring.length > 0 && (
                <AlertBox title={lic.expiring.length + ' licence(s) expiring within 90 days'} tone='warning'>
                  {lic.expiring.map((x) => <p key={x.name}>{x.name}: {x.days} day(s) left</p>)}
                </AlertBox>
              )}
              {lic.missing.length > 0 && (
                <AlertBox title={lic.missing.length + ' clinical staff with no practising licence on file'} tone='warning'>
                  <p>{lic.missing.join(', ')}</p>
                </AlertBox>
              )}
              {data.contracts_ending.length > 0 && (
                <AlertBox title='Contracts ending within 60 days' tone='warning'>
                  {data.contracts_ending.map((x) => <p key={x.name}>{x.name}: {formatDate(x.contract_end_date)}</p>)}
                </AlertBox>
              )}
              {data.probation_ending.length > 0 && (
                <AlertBox title='Probation ending within 30 days' tone='info'>
                  {data.probation_ending.map((x) => <p key={x.name}>{x.name}: {formatDate(x.probation_end_date)}</p>)}
                </AlertBox>
              )}
              {data.unlinked_accounts > 0 && (
                <AlertBox title={data.unlinked_accounts + ' staff member(s) have no system account linked'} tone='info'>
                  <p>Link accounts from the staff profile so employees can use self-service.</p>
                </AlertBox>
              )}
            </div>
          )}
        </div>

        <div className='bg-white border border-[var(--color-border)] rounded-lg p-5'>
          <p className='text-sm font-medium text-[var(--color-ink)] mb-4'>On leave today</p>
          {data.on_leave_today.length === 0 ? (
            <p className='text-xs text-slate-400'>Nobody is on approved leave today.</p>
          ) : (
            <div className='space-y-1'>
              {data.on_leave_today.map((x, i) => (
                <p key={i} className='text-sm text-slate-600'>{x.name} <span className='text-xs text-slate-400'>({x.leave_type})</span></p>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className='grid grid-cols-3 gap-6'>
        <Chart title='Headcount by department' data={data.by_department} color='#1D4E89' />
        <Chart title='Headcount by cadre' data={data.by_cadre} color='#059669' />
        <Chart title='Employment type' data={data.by_type} color='#D97706' />
      </div>
    </div>
  );
}
