import type { Fix, GeoPermission, GeoProblem, Watcher } from './geo-types';

// expo-location's web watcher passes its own option object to the browser (so
// high accuracy is never requested) and drops errors, and its one-shot read
// accepts any cached position. Talk to the Geolocation API directly instead.

const toFix = (p: GeolocationPosition): Fix => ({
  latitude: p.coords.latitude, longitude: p.coords.longitude,
  accuracy: Number.isFinite(p.coords.accuracy) ? p.coords.accuracy : null, at: p.timestamp || Date.now(),
});

function blocked(): GeoProblem | null {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return 'unsupported';
  if (typeof window !== 'undefined' && window.isSecureContext === false) return 'insecure';
  return null;
}

function problem(error: GeolocationPositionError): GeoProblem {
  if (error.code === error.PERMISSION_DENIED) return 'denied';
  if (error.code === error.TIMEOUT) return 'weak';
  return 'unavailable';
}

/** Must be called from a user gesture on iOS Safari so the permission prompt appears. */
export function watchLocation(onFix: (fix: Fix) => void, onProblem: (problem: GeoProblem) => void): Watcher {
  const early = blocked();
  if (early) { onProblem(early); return { stop: () => {} }; }
  // Once a position has arrived, "position unavailable" is a passing gap (indoors, between
  // buildings, iOS kCLErrorLocationUnknown), not a reason to stop: report it as a weak signal.
  let located = false;
  const id = navigator.geolocation.watchPosition(p => { located = true; onFix(toFix(p)); }, e => {
    const kind = problem(e);
    onProblem(located && kind === 'unavailable' ? 'weak' : kind);
  }, { enableHighAccuracy: true, maximumAge: 3000, timeout: 20000 });
  return { stop: () => navigator.geolocation.clearWatch(id) };
}

/** A fresh reading (never a cached one) for check-ins. */
export function currentLocation(): Promise<Fix> {
  const early = blocked();
  if (early) return Promise.reject(Object.assign(Error(early), { problem: early }));
  return new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(
    p => resolve(toFix(p)),
    e => reject(Object.assign(Error(e.message), { problem: problem(e) })),
    { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }));
}

/** Whether the position can be read without a permission prompt appearing. */
export async function locationPermission(): Promise<GeoPermission> {
  if (blocked()) return 'denied';
  try { return (await navigator.permissions.query({ name: 'geolocation' })).state; } catch { return 'unknown'; }
}
