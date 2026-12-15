export function level(xp: number) {
  const value = Math.max(0, Math.floor(xp));
  return { rank: 1 + Math.floor(value / 500), points: value % 500, fraction: value % 500 / 500 };
}
export function progress(rows: { done: boolean }[]) {
  const done = rows.filter(row => row.done).length;
  return { done, total: rows.length, percent: rows.length ? Math.round(100 * done / rows.length) : 0 };
}
