import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import StatusPill from './StatusPill';

const TZ = 'Africa/Dar_es_Salaam';

function formatDate(isoString) {
  return new Date(isoString).toLocaleDateString('en-GB', { timeZone: TZ, day: '2-digit', month: 'short', year: 'numeric' });
}

const STATUS_MAP = { draft: 'pending', sent: 'pending', partially_paid: 'pending', paid: 'active', overdue: 'critical' };

export default function InvoiceList({ refreshKey, onPay, onView }) {
  const [invoices, setInvoices] = useState([]);
  const [patients, setPatients] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    Promise.all([api.listInvoices(), api.listPatients('')])
      .then(([inv, pats]) => {
        const patientMap = {};
        pats.forEach((p) => { patientMap[p.id] = p; });
        setPatients(patientMap);
        setInvoices(inv);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [refreshKey]);

  if (loading) return <p className='text-sm text-slate-500 mt-6'>Loading invoices...</p>;
  if (error) return <p className='text-sm text-[var(--color-status-critical)] mt-6'>{error}</p>;

  if (invoices.length === 0) {
    return (
      <div className='mt-6 border border-dashed border-[var(--color-border)] rounded-lg p-10 text-center'>
        <p className='text-sm text-slate-500'>No invoices created yet.</p>
      </div>
    );
  }

  return (
    <div className='mt-6 bg-white border border-[var(--color-border)] rounded-lg overflow-hidden'>
      <table className='w-full text-sm'>
        <thead>
          <tr className='border-b border-[var(--color-border)] bg-slate-50 text-left text-xs font-medium text-slate-500 uppercase tracking-wide'>
            <th className='px-4 py-3'>Invoice</th>
            <th className='px-4 py-3'>Patient</th>
            <th className='px-4 py-3'>Date</th>
            <th className='px-4 py-3'>Total</th>
            <th className='px-4 py-3'>Status</th>
            <th className='px-4 py-3'></th>
          </tr>
        </thead>
        <tbody>
          {invoices.map((inv) => {
            const patient = patients[inv.patient_id];
            return (
              <tr key={inv.id} className='border-b border-[var(--color-border)] last:border-0 hover:bg-slate-50 cursor-pointer' onClick={() => onView(inv, patient)}>
                <td className='px-4 py-3 font-medium text-[var(--color-primary)]'>{inv.invoice_number}</td>
                <td className='px-4 py-3 text-slate-600'>{patient ? patient.first_name + ' ' + patient.last_name : 'Unknown'}</td>
                <td className='px-4 py-3 text-slate-600'>{formatDate(inv.created_at)}</td>
                <td className='px-4 py-3 text-slate-600'>TZS {inv.total.toLocaleString()}</td>
                <td className='px-4 py-3'>
                  <StatusPill status={STATUS_MAP[inv.status] || 'pending'}>{inv.status.replace('_', ' ')}</StatusPill>
                </td>
                <td className='px-4 py-3 text-right' onClick={(e) => e.stopPropagation()}>
                  {inv.status !== 'paid' && (
                    <button onClick={() => onPay(inv)} className='text-xs font-medium text-[var(--color-primary)] hover:underline'>
                      Record payment
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
