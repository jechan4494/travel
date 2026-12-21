import { useEffect, useState, type ReactNode } from 'react';
import { AppState, ActivityIndicator } from 'react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cloud } from '@/lib/cloud';
import { Sync } from '@/features/trips/Sync';
import { JoinWatcher } from '@/features/trips/joins';
import { InviteJoiner } from '@/features/trips/invite';
import { User } from './user';

export { useUser } from './user';

function Scope({ id, children }: { id: string; children: ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: {
    queries: { retry: 1, staleTime: 15000 },
  } }));
  useEffect(() => () => client.clear(), [client]);
  return (
    <User.Provider value={id}>
      <QueryClientProvider client={client}>{id && <><Sync /><InviteJoiner /><JoinWatcher /></>}{children}</QueryClientProvider>
    </User.Provider>
  );
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [id, setId] = useState<string | null>(cloud ? null : '');
  useEffect(() => {
    if (!cloud) return;
    const auth = cloud.auth;
    const { data } = auth.onAuthStateChange((_, session) => setId(session?.user.id ?? ''));
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') void auth.startAutoRefresh();
      else void auth.stopAutoRefresh();
    });
    if (AppState.currentState === 'active') void auth.startAutoRefresh();
    return () => {
      sub.remove();
      data.subscription.unsubscribe();
      void auth.stopAutoRefresh();
    };
  }, []);
  if (id === null) return <ActivityIndicator style={{ flex: 1 }} />;
  return <Scope key={id} id={id}>{children}</Scope>;
}
