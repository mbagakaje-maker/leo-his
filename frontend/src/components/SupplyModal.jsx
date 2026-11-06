export default function SupplyModal({ title, subtitle, onClose, width = 'max-w-md', children }) {
  return (
    <div className='fixed inset-0 z-50 flex items-center justify-center p-4'>
      <div className='absolute inset-0 bg-black/30' onClick={onClose} />
      <div className={'relative w-full bg-white rounded-lg shadow-xl max-h-[90vh] overflow-y-auto ' + width}>
        <div className='px-6 py-4 border-b border-[var(--color-border)]'>
          <h2 className='text-lg font-semibold text-[var(--color-ink)]'>{title}</h2>
          {subtitle && <p className='text-sm text-slate-500 mt-0.5'>{subtitle}</p>}
        </div>
        <div className='p-6'>{children}</div>
      </div>
    </div>
  );
}
