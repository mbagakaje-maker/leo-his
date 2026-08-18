export default function StatusPill({ status, children }) {
  const styles = {
    active: 'text-[var(--color-status-active)] bg-[var(--color-status-active-bg)]',
    pending: 'text-[var(--color-status-pending)] bg-[var(--color-status-pending-bg)]',
    critical: 'text-[var(--color-status-critical)] bg-[var(--color-status-critical-bg)]',
  };

  const pillClass = 'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ' +
    (styles[status] || styles.pending);

  return (
    <span className={pillClass}>
      {children}
    </span>
  );
}
