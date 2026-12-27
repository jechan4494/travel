// TypeScript's platform-neutral lookup uses this file. Expo bundles geo.web.ts
// (browser Geolocation API) or geo.native.ts (expo-location) per platform.
export { currentLocation, locationPermission, watchLocation } from './geo.native';
export type { Fix, GeoPermission, GeoProblem, Watcher } from './geo-types';
