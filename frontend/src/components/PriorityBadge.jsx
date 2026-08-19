const PRIORITY_STYLES = {
  critical: 'text-[var(--color-status-critical)] bg-[var(--color-status-critical-bg)]',
  high: 'text-orange-700 bg-orange-50',
  medium: 'text-[var(--color-status-pending)] bg-[var(--color-status-pending-bg)]',
  low: 'text-slate-600 bg-slate-100',
};

const PRIORITY_LABELS = {
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

export default function PriorityBadge({ priority }) {
  const style = PRIORITY_STYLES[priority] || PRIORITY_STYLES.medium;
  return (
    <span className={'inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold ' + style}>
      {PRIORITY_LABELS[priority] || 'Medium'}
    </span>
  );
}
