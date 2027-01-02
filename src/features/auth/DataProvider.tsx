import { useEffect, useState, type ReactNode } from 'react';
import { AppState, ActivityIndicator } from 'react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cloud } from '@/lib/cloud';
import { arrival } from './arrival';
import { Sync } from '@/features/trips/Sync';
import { JoinWatcher } from '@/features/trips/joins';
import { InviteJoiner } from '@/features/trips/invite';
import { OnboardingGate } from '@/features/social/Gate';
import { SocialWatcher } from '@/features/social/Watcher';
import { User } from './user';
import { wireConnectivity } from '@/services/online';
import { retryDelay, retryRead } from '@/services/api';

wireConnectivity();

export { useUser } from './user';

function Scope({ id, children }: { id: string; children: ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: {
    // offlineFirst: cached answers show at once and requests wait for the network instead of failing.
    queries: { retry: retryRead, retryDelay, staleTime: 15000, networkMode: 'offlineFirst' },
    mutations: { networkMode: 'offlineFirst' },
  } }));
  useEffect(() => () => client.clear(), [client]);
  return (
    <User.Provider value={id}>
      <QueryClientProvider client={client}>{id && <><Sync /><InviteJoiner /><JoinWatcher /><SocialWatcher /><OnboardingGate /></>}{children}</QueryClientProvider>
    </User.Provider>
  );
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [id, setId] = useState<string | null>(cloud ? null : '');
  useEffect(() => {
    if (!cloud) return;
    const auth = cloud.auth;
    let stop = () => {}, gone = false;
    const listen = () => { if (!gone) { const { data } = auth.onAuthStateChange((_, session) => setId(session?.user.id ?? '')); stop = () => data.subscription.unsubscribe(); } };
    // Back from a mail link or from Kakao: sign in with what they brought before anything is shown.
    const brought = arrival.tokens;
    arrival.tokens = null;
    if (brought) void auth.setSession(brought).then(({ error }) => { if (error) { arrival.recovery = false; arrival.error = 'unknown'; } }).catch(() => { arrival.recovery = false; arrival.error = 'unknown'; }).finally(listen);
    else listen();
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') void auth.startAutoRefresh();
      else void auth.stopAutoRefresh();
    });
    if (AppState.currentState === 'active') void auth.startAutoRefresh();
    return () => {
      sub.remove();
      gone = true;
      stop();
      void auth.stopAutoRefresh();
    };
  }, []);
  if (id === null) return <ActivityIndicator style={{ flex: 1 }} />;
  return <Scope key={id} id={id}>{children}</Scope>;
}
