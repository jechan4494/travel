// TypeScript's platform-neutral lookup uses this file. Expo bundles geo.web.ts
// (browser Geolocation API) or geo.native.ts (expo-location) per platform.
export { currentLocation, watchLocation } from './geo.native';
export type { Fix, GeoProblem, Watcher } from './geo-types';
