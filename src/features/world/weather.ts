import { useQuery } from '@tanstack/react-query';
import { getJson } from '@/features/places/osm';
import type { LngLat } from './motion';

/** WMO codes as the forecast gives them. */
const sky = (code: number): { icon: string; label: string } => code === 0 ? { icon: 'sun', label: '맑음' } : code <= 2 ? { icon: 'sun', label: '대체로 맑음' } : code === 3 ? { icon: 'cloud', label: '흐림' }
  : code <= 48 ? { icon: 'cloud', label: '안개' } : code <= 67 || code >= 80 && code <= 82 ? { icon: 'rain', label: '비' } : code <= 77 || code === 85 || code === 86 ? { icon: 'rain', label: '눈' } : { icon: 'rain', label: '뇌우' };
type Answer = { current?: { temperature_2m?: number; weather_code?: number }; daily?: { temperature_2m_max?: number[]; temperature_2m_min?: number[]; precipitation_probability_max?: number[] } };

/** Today's weather in the trip's area from Open-Meteo (free, no key). The area only, to about 10 km: never where I stand. Nothing is shown when it cannot be had. */
export function useWeather(near: LngLat | null, day: string) {
  const at = near && near.map(v => v.toFixed(1)).join();
  return useQuery({ queryKey: ['weather', at, day], enabled: !!at, staleTime: 30 * 60_000, gcTime: 3_600_000, retry: 1, queryFn: async ({ signal }) => {
    const [lng, lat] = at!.split(',');
    const a = await getJson(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=1`, 6000, signal) as Answer;
    const now = a.current?.temperature_2m, code = a.current?.weather_code;
    if (now == null || code == null) throw Error('no weather');
    return { ...sky(code), now: Math.round(now), high: a.daily?.temperature_2m_max?.[0], low: a.daily?.temperature_2m_min?.[0], rain: a.daily?.precipitation_probability_max?.[0] };
  } }).data;
}
