type MarkerPoint = { location: { latitude: number; longitude: number } };
export function cluster<T extends MarkerPoint>(rows: T[], span: number) {
  const groups = new Map<string, T[]>();
  const cell = Math.max(span / 8, 0.000001);
  for (const row of rows) {
    const { latitude, longitude } = row.location;
    const key = Math.floor(latitude / cell) + ':' + Math.floor(longitude / cell);
    const group = groups.get(key) ?? [];
    group.push(row);
    groups.set(key, group);
  }
  return [...groups.values()].map(group => ({
    group,
    latitude: group.reduce((n, r) => n + r.location.latitude, 0) / group.length,
    longitude: group.reduce((n, r) => n + r.location.longitude, 0) / group.length,
  }));
}
