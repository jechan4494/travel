/**
 * Only quest completions wait in the offline queue, and only when the server never
 * answered (status 0) or was briefly unavailable. Real refusals (4xx) surface at once.
 */
export function queueable(operation: string, status: unknown, http: number | undefined) {
  return operation === 'quest_status' && status === 'COMPLETED' && http !== undefined && [0, 502, 503, 504].includes(http);
}
