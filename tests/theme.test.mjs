import assert from 'node:assert/strict';
import test from 'node:test';
import { color, dark, light } from '../src/theme/tokens.ts';

const lum = hex => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
test('every pair of text and ground reads at 4.5:1 or better', () => {
  const pairs = [['onPrimary', 'primary'], ['onPrimary', 'primaryInk'], ['onPrimary', 'done'], ['onPrimary', 'secondaryInk'], ['primaryInk', 'primarySoft'], ['secondaryInk', 'secondarySoft'], ['accentInk', 'accentSoft'],
    ['accentInk', 'accent'], ['text', 'bg'], ['text', 'sunken'], ['text', 'accent'], ['muted', 'bg'], ['muted', 'surface'], ['muted', 'sunken'], ['muted', 'primarySoft'], ['primary', 'surface'], ['primary', 'primarySoft']];
  for (const [a, b] of pairs) assert.ok(ratio(color[a], color[b]) >= 4.5, `${a} on ${b}: ${ratio(color[a], color[b]).toFixed(2)}`);
  for (const c of [light, dark]) for (const [a, b] of [['ink', 'bg'], ['ink', 'surface'], ['ink', 'tint'], ['muted', 'bg'], ['muted', 'surface'], ['accent', 'bg'], ['accent', 'surface'], ['onAction', 'action']])
    assert.ok(ratio(c[a], c[b]) >= 4.5, `${a} on ${b}: ${ratio(c[a], c[b]).toFixed(2)}`);
});
