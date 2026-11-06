import { useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { api } from '../lib/api';

function KpiCard({ label, value, tone = 'default' }) {
  const toneClass = {
    default: 'text-[var(--color-ink)]',
    active: 'text-[var(--color-status-active)]',
    pending: 'text-[var(--color-status-pending)]',
  }[tone];

  return (
    <div className='bg-white border border-[var(--color-border)] rounded-lg p-5'>
      <p className='text-xs font-medium text-slate-500 uppercase tracking-wide mb-2'>{label}</p>
      <p className={'text-2xl font-semibold ' + toneClass}>{value}</p>
    </div>
  );
}

const METHOD_COLORS = { cash: '#059669', mpesa: '#1D4E89', card: '#D97706', insurance: '#7C3AED' };

export default function AccountsDashboard() {
  const [invoices, setInvoices] = useState([]);
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([api.listInvoices(), api.listPayments()])
      .then(([inv, pay]) => { setInvoices(inv); setPayments(pay); })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <p className='text-sm text-slate-500 mt-6'>Loading dashboard...</p>;

  const totalRevenue = payments.reduce((sum, p) => sum + p.amount, 0);
  const totalOutstanding = invoices.reduce((sum, inv) => {
    const paidForInvoice = payments.filter((p) => p.invoice_id === inv.id).reduce((s, p) => s + p.amount, 0);
    return sum + Math.max(0, inv.total - paidForInvoice);
  }, 0);
  const paidCount = invoices.filter((i) => i.status === 'paid').length;
  const outstandingCount = invoices.filter((i) => i.status !== 'paid').length;

  const methodCounts = {};
  payments.forEach((p) => { methodCounts[p.method] = (methodCounts[p.method] || 0) + p.amount; });
  const methodData = Object.entries(methodCounts).map(([method, amount]) => ({ method, amount }));

  const statusData = [
    { status: 'Paid', count: paidCount },
    { status: 'Outstanding', count: outstandingCount },
  ];

  return (
    <div className='mt-6 space-y-6'>
      <div className='grid grid-cols-4 gap-4'>
        <KpiCard label='Total Revenue Collected' value={'TZS ' + totalRevenue.toLocaleString()} tone='active' />
        <KpiCard label='Total Outstanding' value={'TZS ' + totalOutstanding.toLocaleString()} tone='pending' />
        <KpiCard label='Invoices Paid' value={paidCount} />
        <KpiCard label='Invoices Outstanding' value={outstandingCount} />
      </div>

      <div className='grid grid-cols-2 gap-6'>
        <div className='bg-white border border-[var(--color-border)] rounded-lg p-5'>
          <p className='text-sm font-medium text-[var(--color-ink)] mb-4'>Invoice Status</p>
          <ResponsiveContainer width='100%' height={220}>
            <BarChart data={statusData}>
              <CartesianGrid strokeDasharray='3 3' stroke='#E2E8F0' />
              <XAxis dataKey='status' tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey='count' fill='#1D4E89' radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className='bg-white border border-[var(--color-border)] rounded-lg p-5'>
          <p className='text-sm font-medium text-[var(--color-ink)] mb-4'>Revenue by Payment Method</p>
          {methodData.length === 0 ? (
            <p className='text-xs text-slate-400'>No payments recorded yet.</p>
          ) : (
            <ResponsiveContainer width='100%' height={220}>
              <PieChart>
                <Pie data={methodData} dataKey='amount' nameKey='method' cx='50%' cy='50%' innerRadius={50} outerRadius={80} label={(entry) => entry.method}>
                  {methodData.map((entry) => (
                    <Cell key={entry.method} fill={METHOD_COLORS[entry.method] || '#94A3B8'} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </div>
  );
}
