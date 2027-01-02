// OpenStreetMap opening_hours: worded in the reader's language, and "open now" only for the plain rules we fully understand.
import type { Lang } from './lang';
import { hourWords } from './words';

const days = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const dayWord = (day: number, lang: Lang) => new Intl.DateTimeFormat(lang, { weekday: 'short', timeZone: 'UTC' }).format(Date.UTC(2024, 0, 1 + day));

/** "Mo-Fr 11:00-22:00; Sa,Su off" in Korean: "월-금 11:00-22:00 · 토,일 휴무". */
export function hoursIn(raw: string | null | undefined, lang: Lang): string | null {
  if (!raw) return null;
  if (raw.trim() === '24/7') return hourWords.always![lang];
  return raw.slice(0, 200).replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su)\b/g, d => dayWord(days.indexOf(d), lang)).replace(/\bPH\b/g, hourWords.holiday![lang])
    .replace(/\b(off|closed)\b/g, hourWords.off![lang]).replace(/\s*;\s*/g, ' · ').slice(0, 160);
}

type Span = [number, number];
/** Minutes open on each weekday (Monday first), or null when a rule says more than days and times. */
export function week(raw: string): Span[][] | null {
  if (raw.trim() === '24/7') return days.map(() => [[0, 1440]]);
  const out: Span[][] = days.map(() => []);
  for (const rule of raw.split(';').map(r => r.trim()).filter(Boolean)) {
    const m = /^(?:((?:Mo|Tu|We|Th|Fr|Sa|Su|PH)(?:\s*[-,]\s*(?:Mo|Tu|We|Th|Fr|Sa|Su|PH))*)\s*:?\s*)?(off|closed|\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2}(?:\s*,\s*\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2})*)$/.exec(rule);
    if (!m) return null;
    const spans: Span[] = /off|closed/.test(m[2]!) ? [] : m[2]!.split(',').map(s => {
      const [a, b] = s.split('-').map(t => { const [h, n] = t.trim().split(':').map(Number); return h! * 60 + n!; });
      return [a!, b! <= a! ? b! + 1440 : b!];
    });
    const on = new Set<number>();
    for (const part of (m[1] ?? 'Mo-Su').replace(/\s/g, '').split(',')) {
      const [a, b] = part.split('-').map(d => days.indexOf(d));
      if (a! < 0) continue; // Public holidays: which days they are is not known here.
      if (b === undefined) on.add(a!); else for (let i = a!; ; i = (i + 1) % 7) { on.add(i); if (i === b || b < 0) break; }
    }
    for (const d of on) out[d] = spans;
  }
  return out;
}
/** Open at this moment at the place? null when it cannot be told. */
export function openNow(raw: string | null | undefined, timeZone: string, at = new Date()): boolean | null {
  const rules = raw ? week(raw) : null;
  if (!rules) return null;
  let parts: Intl.DateTimeFormatPart[];
  try { parts = new Intl.DateTimeFormat('en-GB', { timeZone, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(at); } catch { return null; }
  const get = (type: string) => parts.find(p => p.type === type)?.value ?? '';
  const day = days.indexOf(get('weekday').slice(0, 2)), now = +get('hour') * 60 + +get('minute');
  if (day < 0 || Number.isNaN(now)) return null;
  return rules[day]!.some(([a, b]) => now >= a && now < b) || rules[(day + 6) % 7]!.some(([, b]) => now < b - 1440);
}
