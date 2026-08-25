import { useEffect, useState } from 'react';
import { api } from '../lib/api';

export default function WardOccupancy({ refreshKey }) {
  const [wards, setWards] = useState([]);
  const [beds, setBeds] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([api.listWards(), api.listBeds()])
      .then(([w, b]) => { setWards(w); setBeds(b); })
      .finally(() => setLoading(false));
  }, [refreshKey]);

  if (loading) return <p className='text-sm text-slate-500 mt-6'>Loading ward occupancy...</p>;

  return (
    <div className='mt-6 space-y-4'>
      {wards.map((ward) => {
        const wardBeds = beds.filter((b) => b.ward_id === ward.id);
        const occupied = wardBeds.filter((b) => b.status === 'occupied').length;
        return (
          <div key={ward.id} className='bg-white border border-[var(--color-border)] rounded-lg p-4'>
            <div className='flex items-center justify-between mb-3'>
              <div>
                <p className='text-sm font-semibold text-[var(--color-ink)]'>{ward.name}</p>
                <p className='text-xs text-slate-500 capitalize'>{ward.ward_type} ward</p>
              </div>
              <p className='text-xs text-slate-500'>{occupied} / {wardBeds.length} beds occupied</p>
            </div>
            <div className='grid grid-cols-8 gap-2'>
              {wardBeds.map((bed) => (
                <div
                  key={bed.id}
                  className={
                    'text-xs font-medium rounded-md py-2 text-center border ' +
                    (bed.status === 'available'
                      ? 'bg-[var(--color-status-active-bg)] text-[var(--color-status-active)] border-[var(--color-status-active)]'
                      : 'bg-[var(--color-status-critical-bg)] text-[var(--color-status-critical)] border-[var(--color-status-critical)]')
                  }
                >
                  {bed.bed_number}
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
