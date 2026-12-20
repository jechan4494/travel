import type { Command } from '@/types/adventure';

const prefix = 'tripquest:offline:';

function storage() {
  if (typeof window === 'undefined') return undefined;
  return window.localStorage;
}

export function read<T>(key: string): T | undefined {
  try {
    const source = storage()?.getItem(prefix + key);
    return source === null || source === undefined ? undefined : JSON.parse(source) as T;
  } catch {
    // Storage can be unavailable in browser privacy modes or contain old invalid JSON.
    return undefined;
  }
}

export function write(key: string, data: unknown) {
  const target = storage();
  if (!target) return;
  if (data === undefined) target.removeItem(prefix + key);
  else target.setItem(prefix + key, JSON.stringify(data));
}

export function remember<T>(key: string, data: T) {
  try { write(key, data); } catch { /* Cached snapshots are optional; online data remains usable. */ }
  return data;
}

export function pending(key: string) {
  return read<Command[]>('queue-' + key) ?? [];
}

export function enqueue(key: string, command: Command) {
  const list = pending(key);
  // A quest waits once (its latest completion); a new record waits under its own request id.
  const same = (item: Command) => command.payload.id != null ? item.payload.id === command.payload.id
    : item.request_id === command.request_id;
  if (!list.some(same)) write('queue-' + key, [...list, command]);
}

export function discard(key: string, request: string) {
  write('queue-' + key, pending(key).filter(command => command.request_id !== request));
}
