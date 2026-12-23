import { create } from 'zustand';

/**
 * What the app knows about its connection, for the status banner:
 *  - offline: the phone has no internet (roaming off, eSIM switching, airplane mode)
 *  - server: the last API answer; 'waking' while a request has waited over 6 s (Render Free sleeps when idle)
 */
export type ServerState = 'ok' | 'waking' | 'down';
type Connection = {
  offline: boolean; server: ServerState; slow: number; lastOk: number;
  setOffline: (offline: boolean) => void;
  started: () => () => void;
  answered: (ok: boolean) => void;
};

export const useConnection = create<Connection>(set => ({
  offline: false, server: 'ok', slow: 0, lastOk: 0,
  setOffline: offline => set({ offline }),
  started: () => {
    let done = false;
    let slowed = false;
    const timer = setTimeout(() => {
      if (done) return;
      slowed = true;
      set(s => ({ slow: s.slow + 1, server: s.server === 'down' ? 'down' : 'waking' }));
    }, 6000);
    return () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (!slowed) return;
      // A slow request that ended without an answer either way (cancelled) no longer counts as waking.
      set(s => { const slow = Math.max(0, s.slow - 1); return { slow, server: s.server === 'waking' && !slow ? 'ok' : s.server }; });
    };
  },
  answered: ok => set(s => ok ? { server: 'ok', lastOk: Date.now(), slow: 0 } : { server: 'down', slow: s.slow }),
}));

/** Banner text, or null when everything is fine. */
export function connectionMessage(state: Pick<Connection, 'offline' | 'server'>, queued: number) {
  const waiting = queued ? ` 보내지 못한 기록 ${queued}건은 연결되면 자동으로 보내요.` : '';
  if (state.offline) return `오프라인이에요. 마지막으로 받은 정보로 보여 줘요.${waiting}`;
  if (state.server === 'waking') return '서버를 깨우는 중이에요. 길게는 1분쯤 걸려요.';
  if (state.server === 'down') return `서버에 연결하지 못했어요. 잠시 후 자동으로 다시 시도해요.${waiting}`;
  return null;
}
