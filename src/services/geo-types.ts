export type Fix = { latitude: number; longitude: number; accuracy: number | null; at: number };
/** denied: user or OS refused; insecure: page is not HTTPS; weak: still trying (timeouts). */
export type GeoProblem = 'denied' | 'unavailable' | 'weak' | 'insecure' | 'unsupported';
/** What the phone would say if asked now, without asking. unknown: this browser does not tell. */
export type GeoPermission = 'granted' | 'prompt' | 'denied' | 'unknown';
export type Watcher = { stop: () => void };
