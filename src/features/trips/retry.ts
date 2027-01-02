/**
 * Quest completions, new quests, arrivals, cleared and skipped stops, my own choices and new travel records wait in the offline queue, and only
 * when the server never answered (status 0) or was briefly unavailable. Real refusals (4xx)
 * surface at once. Each command keeps its request_id, which the database records, so a
 * command that did reach the server before the connection dropped is replayed, not repeated.
 */
export function queueable(operation: string, status: unknown, http: number | undefined) {
  const offline = http !== undefined && [0, 502, 503, 504].includes(http);
  return offline && ((operation === 'quest_status' && status === 'COMPLETED') || ['record', 'visit', 'quest_create', 'quest_done', 'item_done', 'stop', 'mine'].includes(operation));
}
