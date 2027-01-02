import type { Command } from '@/types/adventure';

/** The waiting line with one more change in it. */
export function queued(list: Command[], command: Command): Command[] {
  const id = command.payload.id;
  // Clearing, skipping or reopening a stop: only what was done last counts, so it takes the earlier one's place.
  if (command.operation === 'stop') {
    const rest = list.filter(c => c.operation !== 'stop' || c.payload.id !== id);
    return [...rest, command];
  }
  // A quest waits once (its latest completion); a new record waits under its own request id.
  const same = (item: Command) => id != null && command.operation !== 'mine' ? !['mine', 'stop'].includes(item.operation) && item.payload.id === id : item.request_id === command.request_id;
  return list.some(same) ? list : [...list, command];
}
