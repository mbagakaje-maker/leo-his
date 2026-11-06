import { useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { supplyApi } from '../lib/supplyApi';
import { money } from '../lib/supplyUtils';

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

const LEVEL_CLASS = {
  critical: 'bg-[var(--color-status-critical-bg)] text-[var(--color-status-critical)]',
  warning: 'bg-[var(--color-status-pending-bg)] text-[var(--color-status-pending)]',
  info: 'bg-slate-100 text-slate-600',
};

const BUCKET_COLORS = { 'Expired': '#DC2626', '0-30 days': '#D97706', '31-60 days': '#F59E0B', '61-90 days': '#1D4E89' };

export default function SupplyDashboard({ refreshKey }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setError('');
    supplyApi.dashboard().then(setData).catch((e) => setError(e.message));
  }, [refreshKey]);

  if (error) return <p className='text-sm text-[var(--color-status-critical)] mt-6'>{error}</p>;
  if (!data) return <p className='text-sm text-slate-500 mt-6'>Loading dashboard...</p>;

  return (
    <div className='mt-6 space-y-6'>
      <div className='grid grid-cols-4 gap-4'>
        <Kpi label='Tracked items' value={data.tracked_items} />
        <Kpi label='Stock value' value={money(data.stock_value)} />
        <Kpi label='Out of stock' value={data.out_of_stock} tone={data.out_of_stock ? 'critical' : 'active'} />
        <Kpi label='Low stock' value={data.low_stock} tone={data.low_stock ? 'pending' : 'active'} />
        <Kpi label='Stock-out rate (V and E items)' value={data.stockout_rate_pct + '%'} tone={data.stockout_rate_pct > 1 ? 'critical' : 'active'} />
        <Kpi label='Stock-outs, last 30 days' value={data.stockouts_30d} />
        <Kpi label='Expired units (blocked)' value={data.expired_units} tone={data.expired_units ? 'critical' : 'active'} />
        <Kpi label='Batches expiring in 90 days' value={data.near_expiry_batches} tone={data.near_expiry_batches ? 'pending' : 'active'} />
        <Kpi label='Open purchase orders' value={data.open_purchase_orders} />
        <Kpi label='Awaiting PO approval' value={data.pending_approval} tone={data.pending_approval ? 'pending' : undefined} />
        <Kpi label='Recommendations to review' value={data.pending_recommendations} tone={data.pending_recommendations ? 'pending' : undefined} />
        <Kpi label='Pending requisitions' value={data.pending_requisitions} tone={data.pending_requisitions ? 'pending' : undefined} />
      </div>

      <div className='grid grid-cols-2 gap-6'>
        <div className='bg-white border border-[var(--color-border)] rounded-lg p-5'>
          <p className='text-sm font-medium text-[var(--color-ink)] mb-4'>Expiry exposure (units)</p>
          <ResponsiveContainer width='100%' height={220}>
            <BarChart data={data.expiry_buckets}>
              <CartesianGrid strokeDasharray='3 3' stroke='#E2E8F0' />
              <XAxis dataKey='bucket' tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey='units' radius={[4, 4, 0, 0]}>
                {data.expiry_buckets.map((b) => <Cell key={b.bucket} fill={BUCKET_COLORS[b.bucket] || '#1D4E89'} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className='bg-white border border-[var(--color-border)] rounded-lg p-5'>
          <p className='text-sm font-medium text-[var(--color-ink)] mb-4'>Alerts</p>
          {data.alerts.length === 0 ? (
            <p className='text-xs text-slate-400'>No alerts. Stock position looks healthy.</p>
          ) : (
            <div className='space-y-2'>
              {data.alerts.map((a, i) => (
                <p key={i} className={'text-xs rounded px-3 py-2 ' + (LEVEL_CLASS[a.level] || LEVEL_CLASS.info)}>{a.message}</p>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
