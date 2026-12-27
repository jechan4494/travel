import * as Location from 'expo-location';
import type { Fix, GeoPermission, GeoProblem, Watcher } from './geo-types';

const toFix = (p: Location.LocationObject): Fix => ({
  latitude: p.coords.latitude, longitude: p.coords.longitude, accuracy: p.coords.accuracy ?? null, at: p.timestamp,
});

export function watchLocation(onFix: (fix: Fix) => void, onProblem: (problem: GeoProblem) => void): Watcher {
  let stopped = false;
  let sub: Location.LocationSubscription | null = null;
  (async () => {
    try {
      if (!(await Location.requestForegroundPermissionsAsync()).granted) { if (!stopped) onProblem('denied'); return; }
      if (!(await Location.hasServicesEnabledAsync())) { if (!stopped) onProblem('unavailable'); return; }
      const next = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, distanceInterval: 3, timeInterval: 2000 }, p => onFix(toFix(p)));
      if (stopped) next.remove(); else sub = next;
    } catch {
      if (!stopped) onProblem('unavailable');
    }
  })();
  return { stop: () => { stopped = true; sub?.remove(); } };
}

export async function currentLocation(): Promise<Fix> {
  if (!(await Location.requestForegroundPermissionsAsync()).granted) {
    throw Object.assign(Error('denied'), { problem: 'denied' as GeoProblem });
  }
  return toFix(await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }));
}

/** Whether the position can be read without a permission prompt appearing. */
export async function locationPermission(): Promise<GeoPermission> {
  try {
    const now = await Location.getForegroundPermissionsAsync();
    return now.granted ? 'granted' : now.canAskAgain ? 'prompt' : 'denied';
  } catch { return 'unknown'; }
}
