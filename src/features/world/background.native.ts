import Constants, { ExecutionEnvironment } from 'expo-constants';
import { AppState, Platform } from 'react-native';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { cloud } from '@/lib/cloud';
import { read, remember, write } from '@/services/offline';
import type { Sample } from './gps-policy';
import { backgroundPlausible, backgroundShouldSend, type BackgroundConfig, type BackgroundState } from './background-policy';

export type { BackgroundConfig, BackgroundState } from './background-policy';

/**
 * Background location sharing (iOS "항상 허용", Android foreground service).
 *
 * The task is registered at module load (imported by app/_layout), so iOS can wake the app with new fixes
 * after it went to the background, the screen locked, or another app (camera, KakaoTalk, maps) took over.
 * Each wake-up stores my last location through the share_location RPC (RLS: member, ACTIVE trip, consent)
 * and sends the same position as a Realtime REST broadcast so open maps move at once.
 * Whatever the server refuses for good (trip ended, left, consent or background withdrawn) stops the task.
 */
export const TASK = 'tripquest-background-location';
const CONFIG = 'background-location';
const LAST = 'background-last';

/** Set by the foreground map while it is sending itself, so the task does not send the same fix twice. */
let foregroundAt = 0;
export function foregroundSent() { foregroundAt = Date.now(); }

// Expo Go has no background location on iOS: a development or store build is required.
const supported = (Platform.OS === 'ios' || Platform.OS === 'android')
  && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

function options(saver: boolean): Location.LocationTaskOptions {
  return {
    // Battery saver uses Wi-Fi/cell positioning (about 100 m) and reports only after 60 m of movement.
    accuracy: saver ? Location.Accuracy.Balanced : Location.Accuracy.High,
    distanceInterval: saver ? 60 : 15,
    timeInterval: saver ? 60_000 : 10_000,
    deferredUpdatesInterval: saver ? 60_000 : 15_000,
    deferredUpdatesDistance: saver ? 60 : 15,
    // Never let iOS pause on its own: a paused manager does not resume until the app opens again.
    // Standing still already costs little: with a distance filter no updates arrive.
    pausesUpdatesAutomatically: false,
    activityType: Location.ActivityType.Fitness,
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: 'TripQuest 위치 공유 중',
      notificationBody: '여행 메이트에게 내 위치를 보여 주고 있어요. 앱의 여행 일정 탭에서 끌 수 있어요.',
      notificationColor: '#397D67',
      killServiceOnDestroy: false,
    },
  };
}

export async function stopBackground() {
  write(CONFIG, undefined);
  write(LAST, undefined);
  try {
    if (supported && await Location.hasStartedLocationUpdatesAsync(TASK)) await Location.stopLocationUpdatesAsync(TASK);
  } catch { /* Not running. */ }
}

export function backgroundConfig() {
  return read<BackgroundConfig>(CONFIG) ?? null;
}

export async function backgroundState(): Promise<BackgroundState> {
  if (!supported) return { supported: false, running: false, permission: 'denied', config: null };
  const [running, permission] = await Promise.all([
    Location.hasStartedLocationUpdatesAsync(TASK).catch(() => false),
    Location.getBackgroundPermissionsAsync().then(p => p.granted ? 'granted' : p.canAskAgain ? 'undetermined' : 'denied' as const)
      .catch(() => 'denied' as const),
  ]);
  return { supported: true, running, permission, config: backgroundConfig() };
}

/**
 * Ask for "always" permission (iOS shows its own sheet; after "앱을 사용하는 동안" it may only offer the change
 * later or in Settings) and start the task. Returns the reason when it cannot start.
 */
export async function startBackground(config: BackgroundConfig): Promise<'on' | 'denied' | 'background-denied' | 'unsupported'> {
  if (!supported) return 'unsupported';
  if (!(await Location.requestForegroundPermissionsAsync()).granted) return 'denied';
  if (!(await Location.requestBackgroundPermissionsAsync()).granted) return 'background-denied';
  remember(CONFIG, config);
  write(LAST, undefined);
  try { await Location.startLocationUpdatesAsync(TASK, options(config.saver)); }
  catch { write(CONFIG, undefined); return 'unsupported'; }
  return 'on';
}

/** Change battery mode or hiding without asking again. */
export async function updateBackground(changes: Partial<BackgroundConfig>) {
  const config = backgroundConfig();
  if (!config) return;
  const next = { ...config, ...changes };
  if (changes.saver !== undefined && changes.saver !== config.saver && supported) {
    // Restart with the new accuracy first; keep the old setting if that fails (e.g. permission now "while using").
    try {
      if (await Location.hasStartedLocationUpdatesAsync(TASK)) await Location.startLocationUpdatesAsync(TASK, options(next.saver));
    } catch { return; }
  }
  remember(CONFIG, next);
}

async function send(config: BackgroundConfig, sample: Sample) {
  if (!cloud) return 'keep';
  const { data: { session } } = await cloud.auth.getSession();
  // Logged out, or another account on this phone now: never send for the old one.
  if (!session || session.user.id !== config.user) return 'stop';
  const { error } = await cloud.rpc('share_location', { target: config.trip, lat: sample.lat, lng: sample.lng,
    accuracy: sample.accuracy ?? null });
  if (error) {
    if (error.code !== '42501') return 'keep'; // Network or server trouble: try again with the next fix.
    // Refused: find out whether it is for good (ended, left, consent or background off) or just hidden for now.
    const state = await cloud.rpc('location_prefs', { target: config.trip, changes: {} });
    if (state.error) return state.error.code === '42501' ? 'stop' : 'keep';
    const s = state.data as { consent: boolean; background: boolean; phase: string; hidden_until: string | null };
    if (s.phase !== 'ACTIVE' || !s.consent || !s.background) return 'stop';
    remember(CONFIG, { ...config, hiddenUntil: s.hidden_until ? Date.parse(s.hidden_until) : 0 });
    return 'keep';
  }
  // Open maps move at once; the stored location is what late viewers and the "last seen" time use.
  // channel() hands back the open map's own channel when the app is alive (same topic): use it, and only
  // remove a channel this function created, or the map's live sharing would drop with every fix.
  const topic = 'realtime:trip:' + config.trip;
  const borrowed = cloud.getChannels().some(c => c.topic === topic);
  const channel = cloud.channel('trip:' + config.trip, { config: { private: true } });
  try {
    await cloud.realtime.setAuth(session.access_token);
    await channel.httpSend('pos', { user: config.user, pos: { lng: sample.lng, lat: sample.lat, acc: sample.accuracy, at: sample.at } },
      { timeout: 8000 });
  } catch { /* The stored location is enough. */ } finally { if (!borrowed) void cloud.removeChannel(channel); }
  return 'sent';
}

// Logging out (here or because the session was revoked) stops sending at once.
cloud?.auth.onAuthStateChange(event => { if (event === 'SIGNED_OUT') void stopBackground(); });

if (supported) {
  TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
    if (error || !data?.locations?.length) return;
    const config = backgroundConfig();
    if (!config || Date.now() > config.until) { await stopBackground(); return; }
    if (config.hiddenUntil && Date.now() < config.hiddenUntil) return;
    // While the map is open and sending by itself, stay quiet.
    if (AppState.currentState === 'active' && Date.now() - foregroundAt < 20_000) return;
    const last = read<Sample>(LAST) ?? null;
    let latest: Sample | null = null;
    for (const p of data.locations) {
      const sample: Sample = { lng: p.coords.longitude, lat: p.coords.latitude, accuracy: p.coords.accuracy ?? null, at: p.timestamp };
      if (backgroundPlausible(latest ?? last, sample, config.saver)) latest = sample;
    }
    if (!latest || !backgroundShouldSend(last, latest, config.saver)) return;
    try {
      const outcome = await send(config, latest);
      if (outcome === 'stop') await stopBackground();
      else if (outcome === 'sent') remember(LAST, latest);
    } catch { /* Offline: the next wake-up tries again. */ }
  });
}
