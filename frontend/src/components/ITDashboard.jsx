import { useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, AreaChart, Area } from 'recharts';
import { api } from '../lib/api';

const TZ = 'Africa/Dar_es_Salaam';

function dayKey(isoString) {
  const d = new Date(isoString);
  return d.toLocaleDateString('en-GB', { timeZone: TZ, day: '2-digit', month: 'short' });
}

function KpiCard({ label, value, tone = 'default' }) {
  const toneClass = {
    default: 'text-[var(--color-ink)]',
    active: 'text-[var(--color-status-active)]',
    critical: 'text-[var(--color-status-critical)]',
  }[tone];

  return (
    <div className='bg-white border border-[var(--color-border)] rounded-lg p-5'>
      <p className='text-xs font-medium text-slate-500 uppercase tracking-wide mb-2'>{label}</p>
      <p className={'text-2xl font-semibold ' + toneClass}>{value}</p>
    </div>
  );
}

export default function ITDashboard() {
  const [users, setUsers] = useState([]);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api.listUsers(), api.listAuditLogs()])
      .then(([u, l]) => { setUsers(u); setLogs(l); })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <p className='text-sm text-slate-500 mt-6'>Loading dashboard...</p>;
  if (error) return <p className='text-sm text-[var(--color-status-critical)] mt-6'>{error}</p>;

  const activeCount = users.filter((u) => u.is_active).length;
  const disabledCount = users.length - activeCount;

  const roleCounts = {};
  users.forEach((u) => {
    const label = u.role.replace('_', ' ');
    roleCounts[label] = (roleCounts[label] || 0) + 1;
  });
  const roleData = Object.entries(roleCounts).map(([role, count]) => ({ role, count }));

  const statusData = [
    { name: 'Active', value: activeCount },
    { name: 'Disabled', value: disabledCount },
  ];

  const dayCounts = {};
  logs.forEach((log) => {
    const key = dayKey(log.created_at);
    dayCounts[key] = (dayCounts[key] || 0) + 1;
  });
  const activityData = Object.entries(dayCounts).map(([day, count]) => ({ day, count })).reverse();

  const last24h = logs.filter((l) => Date.now() - new Date(l.created_at).getTime() < 86400000).length;

  return (
    <div className='mt-6 space-y-6'>
      <div className='grid grid-cols-4 gap-4'>
        <KpiCard label='Total staff accounts' value={users.length} />
        <KpiCard label='Active accounts' value={activeCount} tone='active' />
        <KpiCard label='Disabled accounts' value={disabledCount} tone={disabledCount > 0 ? 'critical' : 'default'} />
        <KpiCard label='System events (24h)' value={last24h} />
      </div>

      <div className='grid grid-cols-2 gap-6'>
        <div className='bg-white border border-[var(--color-border)] rounded-lg p-5'>
          <p className='text-sm font-medium text-[var(--color-ink)] mb-4'>Staff by role</p>
          <ResponsiveContainer width='100%' height={220}>
            <BarChart data={roleData}>
              <CartesianGrid strokeDasharray='3 3' stroke='#E2E8F0' />
              <XAxis dataKey='role' tick={{ fontSize: 11 }} interval={0} angle={-20} textAnchor='end' height={50} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey='count' fill='#1D4E89' radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className='bg-white border border-[var(--color-border)] rounded-lg p-5'>
          <p className='text-sm font-medium text-[var(--color-ink)] mb-4'>Account status</p>
          <ResponsiveContainer width='100%' height={220}>
            <PieChart>
              <Pie data={statusData} dataKey='value' nameKey='name' cx='50%' cy='50%' innerRadius={50} outerRadius={80}>
                <Cell fill='#059669' />
                <Cell fill='#DC2626' />
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className='bg-white border border-[var(--color-border)] rounded-lg p-5'>
        <p className='text-sm font-medium text-[var(--color-ink)] mb-4'>System activity (audit events per day)</p>
        <ResponsiveContainer width='100%' height={220}>
          <AreaChart data={activityData}>
            <CartesianGrid strokeDasharray='3 3' stroke='#E2E8F0' />
            <XAxis dataKey='day' tick={{ fontSize: 11 }} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
            <Tooltip />
            <Area type='monotone' dataKey='count' stroke='#1D4E89' fill='#1D4E89' fillOpacity={0.15} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
