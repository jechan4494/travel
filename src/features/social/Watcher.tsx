import { useQueryClient } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { router, usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import { useUser } from '@/features/auth/user';
import { useToast } from '@/features/world/game';
import { useEvents } from '@/features/events/store';
import { cloud } from '@/lib/cloud';
import { useResubscribe } from '@/lib/realtime';
import { api, configured } from '@/services/api';
import { read, remember } from '@/services/offline';
import { chat } from '@/features/world/asks';
import { member, type Snapshot } from '@/types/adventure';
import { useSelection } from '@/stores/selection';
import { channelStatus } from '@/stores/sync';
import { noticeText, refreshSocial, useProfile, type Notice } from './api';

/** Told on the map as an event of the trip that is open there (features/events): a second notice about it would be one too many. */
const onMap: Notice['kind'][] = ['trip_joined', 'place_added', 'schedule_changed', 'quest_created', 'quest_completed', 'quest_answered', 'place_answered', 'trip_started', 'trip_ended'];

/** Where tapping a notification goes. */
export function openNotice(n: Pick<Notice, 'kind' | 'trip_id' | 'ref_id'>, user: string,
  select: (user: string, trip: string) => void) {
  if (n.kind === 'friend_request' || n.kind === 'friend_accepted') { router.push({ pathname: '/', params: { tab: 'friends', at: String(Date.now()) } }); return; }
  if (n.kind === 'trip_invite' && n.ref_id) { router.push({ pathname: '/invite', params: { id: n.ref_id } }); return; }
  if (n.trip_id) {
    select(user, n.trip_id);
    if (n.ref_id && (n.kind === 'place_asked' || n.kind === 'place_answered' || n.kind === 'place_comment')) {
      router.push({ pathname: '/', params: { place: n.ref_id, at: String(Date.now()) } }); return;
    }
    const tab = n.kind === 'quest_created' || n.kind === 'quest_completed' || n.kind === 'quest_answered' ? 'quests'
      : n.kind === 'join_request' || n.kind === 'trip_joined' || n.kind === 'schedule_changed' ? 'trip' : 'map';
    router.push({ pathname: '/', params: { tab, at: String(Date.now()) } });
  }
}

/**
 * Signed-in only. New notifications arrive over Supabase Realtime (the table's RLS lets each person see only
 * their own rows): the inbox refreshes and an in-app banner shows. Phones also register for Expo push so
 * notifications reach them in the background.
 */
export function SocialWatcher() {
  const user = useUser();
  const client = useQueryClient();
  const show = useToast(s => s.show);
  const select = useSelection(s => s.select);
  const profile = useProfile();
  const path = usePathname();
  const pathRef = useRef(path);
  useEffect(() => { pathRef.current = path; }, [path]);
  const inbox = useResubscribe();

  useEffect(() => {
    if (!cloud || !user) return;
    const db = cloud;
    const channel = db.channel('inbox-' + user).on('postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'notifications', filter: 'user_id=eq.' + user }, event => {
        const row = event.new as Notice & { actor_id?: string };
        void refreshSocial(client, user).then(() => {
          if (row.trip_id && row.trip_id === useEvents.getState().trip && onMap.includes(row.kind)) return;
          // The talk, or the card that asks, is on screen already.
          if (row.kind === 'place_comment' && row.ref_id === chat.open) return;
          if (row.kind === 'place_asked' && row.trip_id === useEvents.getState().trip && chat.card) return;
          if (row.kind === 'trip_invite' && chat.card) return;
          const list = client.getQueryData<Notice[]>(['notifications', user]);
          const full = list?.find(n => n.id === row.id) ?? { ...row, actor: null as Notice['actor'], trip_name: null, payload: row.payload ?? {} };
          // The list may not be loaded (nobody opened it): the trip knows the names too.
          const trip = row.trip_id ? client.getQueryData<Snapshot>(['adventure', row.trip_id]) : undefined;
          show(noticeText(full, trip && row.actor_id ? member(trip, row.actor_id) : undefined));
        });
        if (row.trip_id) void client.invalidateQueries({ queryKey: ['adventure', row.trip_id] });
        // A quest suggested to me (or my suggestion answered) shows on the map at once.
        if (row.trip_id && (row.kind === 'quest_proposed' || row.kind === 'quest_answered'))
          void client.invalidateQueries({ queryKey: ['proposals', row.trip_id] });
        if (row.trip_id && (row.kind === 'place_asked' || row.kind === 'place_answered')) void client.invalidateQueries({ queryKey: ['asks', row.trip_id] });
        if (row.trip_id && row.kind === 'place_added') void client.invalidateQueries({ queryKey: ['stays', row.trip_id] });
        if (row.kind === 'trip_joined' || row.kind === 'trip_invite' || row.kind === 'trip_ended' || row.kind === 'trip_started')
          void client.invalidateQueries({ queryKey: ['trips', user] });
      });
    let closed = false;
    // Signed in first (the table's rows are private); then catch up on what came while the channel was down.
    void db.realtime.setAuth().catch(() => undefined).then(() => {
      if (!closed) channel.subscribe(status => {
        if (closed) return;
        channelStatus('inbox', status);
        inbox.onStatus(status);
        if (status === 'SUBSCRIBED') void refreshSocial(client, user);
      });
    });
    const sub = AppState.addEventListener('change', state => { if (state === 'active') void refreshSocial(client, user); });
    return () => { closed = true; sub.remove(); void db.removeChannel(channel); };
  }, [user, client, show, inbox.generation, inbox.onStatus]); // eslint-disable-line react-hooks/exhaustive-deps

  // Push: ask once, after onboarding, on a real phone build. Expo Go (SDK 53+) and the web have no remote push.
  const onboarded = !!profile.data?.onboarded;
  useEffect(() => {
    if (!user || !onboarded || Platform.OS === 'web' || !configured) return;
    let removed = false;
    let cleanup = () => {};
    void (async () => {
      try {
        const Notifications = await import('expo-notifications');
        const Device = await import('expo-device');
        Notifications.setNotificationHandler({ handleNotification: async () => ({
          shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: true }) });
        const response = Notifications.addNotificationResponseReceivedListener(r => {
          const data = r.notification.request.content.data as Partial<Notice> | undefined;
          if (data?.kind) openNotice({ kind: data.kind, trip_id: data.trip_id ?? null, ref_id: data.ref_id ?? null }, user, select);
        });
        cleanup = () => response.remove();
        if (removed || !Device.isDevice || Constants.appOwnership === 'expo') return;
        if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('default', {
          name: '여행 알림', importance: Notifications.AndroidImportance.DEFAULT });
        const asked = read<boolean>('push-asked-' + user);
        const current = await Notifications.getPermissionsAsync();
        let granted = current.granted;
        if (!granted && !asked) {
          remember('push-asked-' + user, true);
          granted = (await Notifications.requestPermissionsAsync()).granted;
        }
        if (!granted) return;
        const projectId = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId
          ?? Constants.easConfig?.projectId;
        if (!projectId) return;
        const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
        if (read<string>('push-token-' + user) === token) return;
        await api('/push-tokens', { method: 'POST', body: { token, platform: Platform.OS } });
        remember('push-token-' + user, token);
      } catch { /* Push is optional: in-app realtime notifications still work. */ }
    })();
    return () => { removed = true; cleanup(); };
  }, [user, onboarded, select]);
  return null;
}
