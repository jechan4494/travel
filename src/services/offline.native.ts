import { File, Paths } from 'expo-file-system';
import type { Command } from '@/types/adventure';

const file = (key: string) => new File(Paths.document, 'tq-' + key + '.json');

export function read<T>(key: string): T | undefined {
  try {
    const source = file(key);
    return source.exists ? JSON.parse(source.textSync()) : undefined;
  } catch {
    return undefined;
  }
}

export function write(key: string, data: unknown) {
  const target = file(key);
  if (data === undefined) {
    if (target.exists) target.delete();
  } else {
    target.write(JSON.stringify(data));
  }
}

export function remember<T>(key: string, data: T) {
  try { write(key, data); } catch { /* Online results are still usable if disk is full. */ }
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
