// MapLibre GL JS 6 loads its tile worker from a file next to its own module URL.
// Metro bundles the library, so that URL is gone: serve the worker from public/
// (Expo copies it to the web root) and point setWorkerUrl at it. Runs on install.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const source = join(dirname(require.resolve('maplibre-gl/package.json')), 'dist', 'maplibre-gl-worker.mjs');
// .js (not .mjs) so every static host serves it with a JavaScript MIME type.
const target = join('public', 'maplibre-gl-worker.js');
if (!existsSync(source)) throw Error('maplibre-gl worker not found: ' + source);
mkdirSync('public', { recursive: true });
copyFileSync(source, target);
console.log('Copied MapLibre worker to ' + target);
