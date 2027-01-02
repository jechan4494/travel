// Which days and times a plan can still be made for: nothing that has already passed. Times are picked on a wheel in
// half-hour steps. Pure: Node's test runner loads it directly.
const two = (n: number) => String(n).padStart(2, '0');
export const isTime = (time: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(time);

/** The clock where the trip is, HH:MM. */
export function tripClock(timezone: string, now = new Date()) {
  try { return new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour12: false, hour: '2-digit', minute: '2-digit' }).format(now).replace(/^24/, '00'); }
  catch { return `${two(now.getHours())}:${two(now.getMinutes())}`; }
}

/** Times of the day still ahead: on the half hour, from `from` on. After 23:30 only 23:30 is left, so a wheel is never empty. */
export function halfHours(from = '00:00') {
  const all = Array.from({ length: 48 }, (_, i) => `${two(i >> 1)}:${i % 2 ? '30' : '00'}`);
  const left = all.filter(t => t >= from);
  return left.length ? left : ['23:30'];
}

/** Where the wheel starts: the half hour that holds `time`, or the first one left. */
export function wheelStart(time: string, from = '00:00') {
  const left = halfHours(from);
  const near = isTime(time) ? `${time.slice(0, 3)}${time.slice(3) < '30' ? '00' : '30'}` : '';
  return left.includes(near) ? near : left[0]!;
}

/** A day can be picked while it is not over. */
export const ahead = (day: string, today: string) => day >= today;
