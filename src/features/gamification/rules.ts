export function progress(rows: { done: boolean }[]) {
  const done = rows.filter(row => row.done).length;
  return { done, total: rows.length, percent: rows.length ? Math.round(100 * done / rows.length) : 0 };
}
