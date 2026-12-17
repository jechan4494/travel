export type Fix = { latitude: number; longitude: number; accuracy: number | null; at: number };
/** denied: user or OS refused; insecure: page is not HTTPS; weak: still trying (timeouts). */
export type GeoProblem = 'denied' | 'unavailable' | 'weak' | 'insecure' | 'unsupported';
export type Watcher = { stop: () => void };
