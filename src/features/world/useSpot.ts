import { useEffect, useState } from 'react';
import type { Category } from '@/types/adventure';
import { lookupPoint } from './network';
import type { Picked } from './places';

export type Spot = { name: string; address: string; category: Category | null; loading: boolean };
/** Names a tapped point (building, street corner) from open map data. A place that already has a name needs only its address. */
export function useSpot(picked: (Picked & { address?: string }) | undefined, stay = false): Spot {
  const [found, setFound] = useState<{ at: string; name: string; address: string; category: Category | null } | null>(null);
  const at = picked ? picked.lat + ',' + picked.lng : '';
  const needed = !!picked && !(picked.name && picked.address);
  const lat = picked?.lat, lng = picked?.lng;
  useEffect(() => {
    if (!needed || lat == null || lng == null) return;
    const controller = new AbortController();
    lookupPoint(lat, lng, stay, controller.signal).then(r => setFound({ at, ...r }))
      .catch(() => { if (!controller.signal.aborted) setFound({ at, name: '', address: '', category: null }); });
    return () => controller.abort();
  }, [at, needed, lat, lng, stay]);
  const mine = found?.at === at ? found : null;
  const street = mine?.address.split(' · ')[0];
  return { name: picked?.name || mine?.name || (mine ? street ? `${street} 근처` : '지도에서 고른 곳' : ''),
    address: picked?.address || mine?.address || '', category: mine?.category ?? null, loading: needed && !mine };
}
