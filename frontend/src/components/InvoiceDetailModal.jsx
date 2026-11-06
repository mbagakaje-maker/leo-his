import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import StatusPill from './StatusPill';

const TZ = 'Africa/Dar_es_Salaam';

function formatDate(isoString) {
  return new Date(isoString).toLocaleDateString('en-GB', { timeZone: TZ, day: '2-digit', month: 'short', year: 'numeric' });
}

const STATUS_MAP = { draft: 'pending', sent: 'pending', partially_paid: 'pending', paid: 'active', overdue: 'critical' };

export default function InvoiceDetailModal({ invoiceId, patient, onClose, onPay }) {
  const [invoice, setInvoice] = useState(null);
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!invoiceId) return;
    setLoading(true);
    Promise.all([api.getInvoice(invoiceId), api.listPayments('invoice_id=' + invoiceId)])
      .then(([inv, pays]) => { setInvoice(inv); setPayments(pays); })
      .finally(() => setLoading(false));
  }, [invoiceId]);

  if (!invoiceId) return null;

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await api.downloadInvoicePdf(invoice.id, invoice.invoice_number);
    } finally {
      setDownloading(false);
    }
  };

  const handleReceiptDownload = async (paymentId) => {
    await api.downloadReceiptPdf(paymentId);
  };

  const totalPaid = payments.reduce((sum, p) => sum + p.amount, 0);
  const balance = invoice ? invoice.total - totalPaid : 0;

  return (
    <div className='fixed inset-0 z-50 flex items-center justify-center p-4'>
      <div className='absolute inset-0 bg-black/30' onClick={onClose} />
      <div className='relative w-full max-w-lg bg-white rounded-lg shadow-xl max-h-[90vh] overflow-y-auto'>
        {loading || !invoice ? (
          <div className='p-6'><p className='text-sm text-slate-500'>Loading invoice...</p></div>
        ) : (
          <>
            <div className='px-6 py-4 border-b border-[var(--color-border)] flex items-center justify-between'>
              <div>
                <h2 className='text-lg font-semibold text-[var(--color-ink)]'>{invoice.invoice_number}</h2>
                <p className='text-sm text-slate-500 mt-0.5'>{patient ? patient.first_name + ' ' + patient.last_name : ''} &middot; {formatDate(invoice.created_at)}</p>
              </div>
              <StatusPill status={STATUS_MAP[invoice.status] || 'pending'}>{invoice.status.replace('_', ' ')}</StatusPill>
            </div>

            <div className='p-6 space-y-4'>
              <div>
                <p className='text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2'>Line Items</p>
                <div className='border border-[var(--color-border)] rounded-md overflow-hidden'>
                  <table className='w-full text-sm'>
                    <thead>
                      <tr className='bg-slate-50 text-xs text-slate-500 uppercase'>
                        <th className='px-3 py-2 text-left'>Description</th>
                        <th className='px-3 py-2 text-right'>Qty</th>
                        <th className='px-3 py-2 text-right'>Unit Price</th>
                        <th className='px-3 py-2 text-right'>Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {invoice.items.map((item, i) => (
                        <tr key={i} className='border-t border-[var(--color-border)]'>
                          <td className='px-3 py-2'>{item.description}</td>
                          <td className='px-3 py-2 text-right'>{item.quantity}</td>
                          <td className='px-3 py-2 text-right'>{item.unit_price.toLocaleString()}</td>
                          <td className='px-3 py-2 text-right'>{item.amount.toLocaleString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className='flex justify-end'>
                <div className='w-48 space-y-1 text-sm'>
                  <div className='flex justify-between text-slate-500'><span>Subtotal</span><span>TZS {invoice.subtotal.toLocaleString()}</span></div>
                  <div className='flex justify-between text-slate-500'><span>Tax</span><span>TZS {invoice.tax.toLocaleString()}</span></div>
                  <div className='flex justify-between font-semibold text-[var(--color-ink)] border-t border-[var(--color-border)] pt-1'><span>Total</span><span>TZS {invoice.total.toLocaleString()}</span></div>
                  <div className='flex justify-between text-[var(--color-status-active)]'><span>Paid</span><span>TZS {totalPaid.toLocaleString()}</span></div>
                  <div className='flex justify-between font-semibold text-[var(--color-status-critical)]'><span>Balance</span><span>TZS {balance.toLocaleString()}</span></div>
                </div>
              </div>

              {payments.length > 0 && (
                <div>
                  <p className='text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2'>Payment History</p>
                  <div className='space-y-1.5'>
                    {payments.map((p) => (
                      <div key={p.id} className='flex items-center justify-between text-xs bg-slate-50 rounded px-3 py-2'>
                        <span className='text-slate-600'>{formatDate(p.recorded_at)} &middot; {p.method} &middot; TZS {p.amount.toLocaleString()}</span>
                        <button onClick={() => handleReceiptDownload(p.id)} className='text-[var(--color-primary)] hover:underline'>Receipt</button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className='flex gap-3 pt-2 border-t border-[var(--color-border)]'>
                <button onClick={onClose} className='flex-1 py-2 text-sm font-medium text-slate-700 border border-[var(--color-border)] rounded-md hover:bg-slate-50'>
                  Close
                </button>
                <button onClick={handleDownload} disabled={downloading}
                  className='flex-1 py-2 text-sm font-medium text-[var(--color-primary)] border border-[var(--color-primary)] rounded-md hover:bg-blue-50 disabled:opacity-50'>
                  {downloading ? 'Downloading...' : 'Download PDF'}
                </button>
                {invoice.status !== 'paid' && (
                  <button onClick={() => onPay(invoice)} className='flex-1 py-2 text-sm font-medium text-white bg-[var(--color-primary)] rounded-md hover:bg-[var(--color-primary-hover)]'>
                    Record payment
                  </button>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
