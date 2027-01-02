import { create } from 'zustand';

/**
 * What the live connections are doing, for the developer screen. Holds no names, tokens or positions.
 */
export type Channel = 'trip' | 'live' | 'inbox';
export type Failure = { at: number; method: string; path: string; status: number };
type State = {
  channels: Partial<Record<Channel, string>>;
  /** When a database change was last pushed to this phone, and for which trip. */
  pushed: { trip: string; at: number } | null;
  /** When the open trip was last read from the server. */
  synced: number;
  /** When my position was last sent and a mate's last arrived. */
  sent: number; heard: number;
  /** How exact my last GPS position was, in metres; null while GPS is off. */
  accuracy: number | null;
  failures: Failure[];
  /** Goes up when something is put in the waiting line, so it is tried soon rather than at the next minute. */
  waiting: number;
};
export const useSync = create<State>()(() => ({ channels: {}, pushed: null, synced: 0, sent: 0, heard: 0, accuracy: null, failures: [], waiting: 0 }));

export const channelStatus = (channel: Channel, status: string) => useSync.setState(s => ({ channels: { ...s.channels, [channel]: status } }));

/** How often to ask the server by itself: seldom while changes are pushed, often while they are not. */
export const pollEvery = (pushed: number, unpushed = 5000) => useSync.getState().channels.trip === 'SUBSCRIBED' ? pushed : unpushed;

/** Ids are taken out of the path, so the list can be shown and shared. */
export const plainPath = (path: string) => path.split('?')[0]!.replace(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/gi, ':id');
export function requestFailed(method: string, path: string, status: number) {
  if (!__DEV__) return;
  useSync.setState(s => ({ failures: [{ at: Date.now(), method, path: plainPath(path), status }, ...s.failures].slice(0, 20) }));
}
