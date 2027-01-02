import type { Command } from '@/types/adventure';
import { queued } from './queue';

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

export const enqueue = (key: string, command: Command) => write('queue-' + key, queued(pending(key), command));

export function discard(key: string, request: string) {
  write('queue-' + key, pending(key).filter(command => command.request_id !== request));
}
