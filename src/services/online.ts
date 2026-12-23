import { focusManager, onlineManager } from '@tanstack/react-query';
import * as Network from 'expo-network';
import { AppState, Platform } from 'react-native';
import { useConnection } from '@/stores/connection';

/**
 * React Query learns when the phone is online (expo-network) and when the app is in front (AppState):
 * paused requests resume and stale screens refresh as soon as the connection or the app comes back.
 */
let wired = false;
export function wireConnectivity() {
  if (wired) return;
  wired = true;
  onlineManager.setEventListener(setOnline => {
    const apply = (state: Network.NetworkState) => {
      const online = !!state.isConnected && state.isInternetReachable !== false;
      useConnection.getState().setOffline(!online);
      setOnline(online);
    };
    void Network.getNetworkStateAsync().then(apply).catch(() => undefined);
    const sub = Network.addNetworkStateListener(apply);
    return () => sub.remove();
  });
  if (Platform.OS !== 'web') {
    focusManager.setEventListener(setFocused => {
      const sub = AppState.addEventListener('change', state => setFocused(state === 'active'));
      return () => sub.remove();
    });
  }
}
