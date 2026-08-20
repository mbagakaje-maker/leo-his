import { useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, AreaChart, Area } from 'recharts';
import { api } from '../lib/api';

const TZ = 'Africa/Dar_es_Salaam';

function todayStr() {
  return new Date().toLocaleDateString('en-CA', { timeZone: TZ });
}

function dayKey(dateInput) {
  const d = new Date(dateInput);
  return d.toLocaleDateString('en-GB', { timeZone: TZ, day: '2-digit', month: 'short' });
}

function KpiCard({ label, value, tone = 'default' }) {
  const toneClass = {
    default: 'text-[var(--color-ink)]',
    active: 'text-[var(--color-status-active)]',
    pending: 'text-[var(--color-status-pending)]',
    critical: 'text-[var(--color-status-critical)]',
  }[tone];

  return (
    <div className='bg-white border border-[var(--color-border)] rounded-lg p-5'>
      <p className='text-xs font-medium text-slate-500 uppercase tracking-wide mb-2'>{label}</p>
      <p className={'text-2xl font-semibold ' + toneClass}>{value}</p>
    </div>
  );
}

const STATUS_COLORS = {
  scheduled: '#D97706',
  'checked-in': '#059669',
  completed: '#1D4E89',
  cancelled: '#DC2626',
  'no-show': '#94A3B8',
};

export default function ReceptionDashboard() {
  const [appointments, setAppointments] = useState([]);
  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([api.listAppointments(), api.listPatients('')])
      .then(([appts, pats]) => {
        setAppointments(appts);
        setPatients(pats);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <p className='text-sm text-slate-500 mt-6'>Loading dashboard...</p>;

  const today = todayStr();
  const todaysAppointments = appointments.filter((a) => a.appointment_date === today);
  const checkedIn = todaysAppointments.filter((a) => a.status === 'checked-in').length;
  const waiting = todaysAppointments.filter((a) => a.status === 'scheduled').length;
  const newToday = patients.filter((p) => {
    const created = new Date(p.created_at).toLocaleDateString('en-CA', { timeZone: TZ });
    return created === today;
  }).length;

  const statusCounts = {};
  todaysAppointments.forEach((a) => { statusCounts[a.status] = (statusCounts[a.status] || 0) + 1; });
  const statusData = Object.entries(statusCounts).map(([status, count]) => ({ status, count }));

  const deptCounts = {};
  todaysAppointments.forEach((a) => { deptCounts[a.department] = (deptCounts[a.department] || 0) + 1; });
  const deptData = Object.entries(deptCounts).map(([department, count]) => ({ department, count }));

  const dayCounts = {};
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    dayCounts[dayKey(d)] = 0;
  }
  patients.forEach((p) => {
    const key = dayKey(p.created_at);
    if (key in dayCounts) dayCounts[key] += 1;
  });
  const trendData = Object.entries(dayCounts).map(([day, count]) => ({ day, count }));

  return (
    <div className='mt-6 space-y-6'>
      <div className='grid grid-cols-4 gap-4'>
        <KpiCard label="Today's Appointments" value={todaysAppointments.length} />
        <KpiCard label='Checked In' value={checkedIn} tone='active' />
        <KpiCard label='Waiting' value={waiting} tone='pending' />
        <KpiCard label='New Registrations Today' value={newToday} />
      </div>

      <div className='grid grid-cols-2 gap-6'>
        <div className='bg-white border border-[var(--color-border)] rounded-lg p-5'>
          <p className='text-sm font-medium text-[var(--color-ink)] mb-4'>Today's Appointment Status</p>
          {statusData.length === 0 ? (
            <p className='text-xs text-slate-400'>No appointments scheduled for today.</p>
          ) : (
            <ResponsiveContainer width='100%' height={220}>
              <PieChart>
                <Pie data={statusData} dataKey='count' nameKey='status' cx='50%' cy='50%' innerRadius={50} outerRadius={80} label={(entry) => entry.status}>
                  {statusData.map((entry) => (
                    <Cell key={entry.status} fill={STATUS_COLORS[entry.status] || '#94A3B8'} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className='bg-white border border-[var(--color-border)] rounded-lg p-5'>
          <p className='text-sm font-medium text-[var(--color-ink)] mb-4'>Today's Appointments by Department</p>
          {deptData.length === 0 ? (
            <p className='text-xs text-slate-400'>No appointments scheduled for today.</p>
          ) : (
            <ResponsiveContainer width='100%' height={220}>
              <BarChart data={deptData}>
                <CartesianGrid strokeDasharray='3 3' stroke='#E2E8F0' />
                <XAxis dataKey='department' tick={{ fontSize: 11 }} interval={0} angle={-20} textAnchor='end' height={50} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey='count' fill='#1D4E89' radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      <div className='bg-white border border-[var(--color-border)] rounded-lg p-5'>
        <p className='text-sm font-medium text-[var(--color-ink)] mb-4'>Patient Registrations &mdash; Last 7 Days</p>
        <ResponsiveContainer width='100%' height={220}>
          <AreaChart data={trendData}>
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
