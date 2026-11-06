const TZ = 'Africa/Dar_es_Salaam';
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

function toDate(value) {
  if (!value) return null;
  const text = String(value);
  if (DATE_ONLY.test(text)) return new Date(text + 'T00:00:00');
  const hasZone = /(Z|[+-]\d{2}:\d{2})$/.test(text);
  return new Date(hasZone ? text : text + 'Z');
}

export function formatDate(value) {
  const d = toDate(value);
  if (!d || isNaN(d.getTime())) return '-';
  if (DATE_ONLY.test(String(value))) {
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }
  return d.toLocaleDateString('en-GB', { timeZone: TZ, day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDateTime(value) {
  const d = toDate(value);
  if (!d || isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('en-GB', { timeZone: TZ, day: '2-digit', month: 'short' }) + ', ' +
    d.toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
}

export const money = (v) => 'TZS ' + Number(v || 0).toLocaleString();
export const num = (v) => (v === '' || v === null || v === undefined ? null : Number(v));

export const inputClass = 'w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]';
export const smallInput = 'px-2 py-1.5 text-xs border border-[var(--color-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]';
export const primaryBtn = 'px-4 py-2 text-sm font-medium text-white bg-[var(--color-primary)] rounded-md hover:bg-[var(--color-primary-hover)] disabled:opacity-50';
export const ghostBtn = 'px-4 py-2 text-sm font-medium text-slate-700 border border-[var(--color-border)] rounded-md hover:bg-slate-50 disabled:opacity-50';
export const linkBtn = 'text-xs font-medium text-[var(--color-primary)] hover:underline disabled:opacity-50';
export const dangerLink = 'text-xs font-medium text-[var(--color-status-critical)] hover:underline disabled:opacity-50';
export const thClass = 'px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wide';
