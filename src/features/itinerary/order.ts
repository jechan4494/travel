export function move<T>(values: T[], from: number, to: number) {
  const result = [...values];
  if (from < 0 || from >= values.length || !Number.isInteger(from)) return result;
  const [value] = result.splice(from, 1);
  result.splice(Math.min(result.length, Math.max(0, Math.round(to))), 0, value!);
  return result;
}
