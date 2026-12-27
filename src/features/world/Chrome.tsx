// Screen chrome around the map: top bar (trip, day, couple, search), map tools,
// travel preview controls and the four-tab bar.
import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Text, TextInput } from '@/components/Text';
import { useKeyboard } from '@/lib/keyboard';
import { Icon } from '@/components/Icon';
import { anchor } from '@/features/tutorial/anchors';
import { tripDay } from '@/features/trips/model';
import { phaseLabels, phaseOf, type Trip } from '@/features/trips/model';
import { color, radius, shadow, spacing, touch } from '@/theme/tokens';
import type { Look } from '@/features/character/look';
import type { Model } from './characters';
import { tabs, useGame, type Tab } from './game';
import type { GpsState } from './live';
import { Portrait } from './panels/AvatarView';
import type { Stage } from './stage';
import { MapButton, Press, tick } from './ui';
import { connectionMessage, useConnection } from '@/stores/connection';

export type Hero = { id: string; name: string; model: Model; look?: Look | null; accent: string; me: boolean; live: boolean };
export const TAB_HEIGHT = 60;
const shortDate = (iso: string) => `${+iso.slice(5, 7)}.${+iso.slice(8, 10)}`;
/** 12.24–27 within one month, 12.30–1.2 across months: short enough for the top bar of a 375-point phone. */
const dateRange = (start: string, end: string) => start.slice(0, 7) === end.slice(0, 7)
  ? `${shortDate(start)}–${+end.slice(8, 10)}` : `${shortDate(start)}–${shortDate(end)}`;

export function TopBar({ top, trip, heroes, level, unread, tracker }: { top: number; trip: Trip | undefined; heroes: Hero[];
  level: { rank: number; fraction: number } | null; unread: number;
  /** The quest tracker, beside a small search button (the field opens over the whole row). */
  tracker?: ReactNode }) {
  const phase = trip ? phaseOf(trip) : null;
  const game = useGame();
  // Below 390 points the trip name needs the room: the party button shows two faces and no level.
  const compact = useWindowDimensions().width < 390;
  const day = trip ? tripDay(trip) : '';
  const dayNumber = /^Day (\d+)/.exec(day)?.[1];
  const badge = !trip ? null : phase === 'PLANNING' || phase === 'ACTIVE'
    ? dayNumber ? { big: dayNumber, small: 'DAY' } : { big: day.replace(/^D-/, ''), small: day.startsWith('D-') ? 'D-' : '' }
    : { big: phaseLabels[phase!], small: '' };
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', top: top + 8, left: 12, right: 12, gap: 8,
      maxWidth: 640, marginHorizontal: 'auto' }}>
      <View pointerEvents="box-none" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Press label={trip ? `여행 ${trip.name}, ${day}. 여행 바꾸기` : '여행 선택'} onPress={() => router.push('/trips')} scaleTo={0.97}
          style={{ flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, overflow: 'hidden',
            backgroundColor: color.surface, borderRadius: radius.lg, paddingLeft: 6, paddingRight: 12, paddingVertical: 6, ...shadow.float }}>
          {badge ? <View style={{ backgroundColor: phase === 'ACTIVE' || phase === 'PLANNING' ? color.primary : color.hold,
            borderRadius: radius.sm + 2, minWidth: 40, height: 40, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' }}>
            {!!badge.small && <Text style={{ color: '#FFFFFF', fontSize: 9, fontWeight: '800', lineHeight: 11, letterSpacing: 0.6, opacity: 0.85 }}>
              {badge.small}</Text>}
            <Text numberOfLines={1} style={{ color: '#FFFFFF', fontSize: badge.big.length > 3 ? 11 : 17, fontWeight: '800', lineHeight: 19 }}>
              {badge.big}</Text>
          </View> : <View style={{ width: 40, height: 40, borderRadius: radius.sm + 2, backgroundColor: color.primarySoft,
            alignItems: 'center', justifyContent: 'center' }}><Icon name="map" size={20} color={color.primaryInk} /></View>}
          <View style={{ flexShrink: 1 }}>
            <Text numberOfLines={1} style={{ color: color.text, fontSize: 16, fontWeight: '800', lineHeight: 21, letterSpacing: -0.3 }}>
              {trip ? trip.name : game.me ? '여행을 골라 주세요' : 'TripQuest'}</Text>
            {trip && <Text numberOfLines={1} style={{ color: color.muted, fontSize: 12, fontWeight: '600', lineHeight: 16 }}>
              {trip.city} · {dateRange(trip.start_date, trip.end_date)}{phase === 'PLANNING' ? ' · 계획 중' : ''}</Text>}
          </View>
          <Icon name="down" size={16} color={color.faint} />
        </Press>
        <View style={{ flex: 1 }} />
        <Press label={`참여자 ${heroes.length}명 · 레벨 ${level?.rank ?? 1}. 전체 보기`} onPress={() => game.focusAll()} scaleTo={0.94}
          style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: color.surface, borderRadius: radius.lg,
            paddingLeft: 5, paddingRight: compact ? 5 : 10, height: 52, gap: 6, ...shadow.float }}>
          <View style={{ flexDirection: 'row' }}>
            {heroes.slice(0, compact ? 2 : 3).map((h, i) => (
              <View key={h.id} style={{ width: 36, height: 36, borderRadius: 13, marginLeft: i ? (compact ? -16 : -12) : 0, borderWidth: 2,
                borderColor: color.surface, backgroundColor: h.me ? color.accentSoft : color.secondarySoft, overflow: 'hidden',
                alignItems: 'center', justifyContent: 'center' }}>
                <Portrait model={h.model} look={h.look} mood={h.live ? 'happy' : 'basic'} size={34} />
                {h.live && <View style={{ position: 'absolute', right: 1, bottom: 1, width: 9, height: 9, borderRadius: 5,
                  backgroundColor: '#3CC48A', borderWidth: 1.5, borderColor: '#FFFFFF' }} />}
              </View>
            ))}
          </View>
          {heroes.length > (compact ? 2 : 3) && <Text style={{ color: color.muted, fontSize: 12, fontWeight: '800' }}>
            +{heroes.length - (compact ? 2 : 3)}</Text>}
          {!compact && <Text style={{ color: color.primaryInk, fontSize: 12, fontWeight: '800' }}>Lv.{level?.rank ?? 1}</Text>}
        </Press>
        <Press label={`알림${unread ? ` 읽지 않음 ${unread}개` : ''}`} onPress={() => router.push('/notifications')} scaleTo={0.9}
          style={{ width: compact ? 48 : 52, height: 52, borderRadius: radius.lg, backgroundColor: color.surface,
            alignItems: 'center', justifyContent: 'center', ...shadow.float }}>
          <Icon name="bell" size={22} color={color.text} active={unread > 0} />
          {unread > 0 && <View style={{ position: 'absolute', top: 8, right: 8, minWidth: 18, height: 18, borderRadius: 9,
            backgroundColor: color.secondary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4,
            borderWidth: 2, borderColor: color.surface }}>
            <Text style={{ color: '#FFFFFF', fontSize: 10, fontWeight: '800' }}>{unread > 99 ? '99+' : unread}</Text>
          </View>}
        </Press>
      </View>
      <SearchField beside={tracker} />
      <ConnectionBanner queued={game.ready?.queue?.length ?? 0} />
    </View>
  );
}

/** A small "장소 검색" button that opens into a field, so the map keeps its space until someone searches. */
function SearchField({ beside }: { beside?: ReactNode }) {
  useEffect(() => () => useKeyboard.setState({ outside: false }), []);
  const game = useGame();
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  async function run() {
    if (text.trim().length < 2 || busy) { if (text.trim()) game.toast('두 글자 이상 입력해 주세요'); return; }
    setBusy(true);
    try { await game.search(text); } catch { game.toast('검색하지 못했어요. 연결을 확인하고 다시 시도해 주세요'); }
    finally { setBusy(false); }
  }
  if (!open && !text && beside) {
    return <View pointerEvents="box-none" style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
      <View pointerEvents="box-none" style={{ flex: 1, alignItems: 'flex-start' }}>{beside}</View>
      <View ref={anchor('search')} collapsable={false}><Press label="장소 검색 열기" onPress={() => setOpen(true)} scaleTo={0.92}
        style={{ width: 48, height: 48, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center',
          backgroundColor: 'rgba(255,255,255,0.96)', ...shadow.float }}>
        <Icon name="search" size={20} color={color.text} />
      </Press></View>
    </View>;
  }
  if (!open && !text) {
    return <View pointerEvents="box-none" style={{ flexDirection: 'row' }}>
      <Press label="장소 검색 열기" onPress={() => setOpen(true)} scaleTo={0.95}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 14, borderRadius: radius.md,
          backgroundColor: 'rgba(255,255,255,0.94)', ...shadow.float }}>
        <Icon name="search" size={17} color={color.text} />
        <Text style={{ color: color.text, fontSize: 14, fontWeight: '700' }}>장소 검색</Text>
      </Press>
    </View>;
  }
  return (
    <Animated.View ref={anchor('search')} entering={FadeIn.duration(160)} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: color.surface,
      borderRadius: radius.md, minHeight: touch + 2, paddingLeft: 12, paddingRight: 4, gap: 8, ...shadow.float }}>
      <Icon name="search" size={20} color={color.muted} />
      <TextInput value={text} onChangeText={setText} onSubmitEditing={run} returnKeyType="search" maxLength={100} autoFocus
        onFocus={() => useKeyboard.setState({ outside: true })}
        onBlur={() => { useKeyboard.setState({ outside: false }); if (!text) setOpen(false); }}
        placeholder="장소 검색 · 도톤보리, 라멘…" placeholderTextColor={color.faint} accessibilityLabel="장소 검색"
        autoCorrect={false} style={{ flex: 1, color: color.text, fontSize: 16, paddingVertical: 10, minWidth: 0 }} />
      {busy ? <ActivityIndicator color={color.primary} style={{ width: 40 }} />
        : <Pressable accessibilityRole="button" accessibilityLabel={text ? '검색어 지우기' : '검색 닫기'} hitSlop={6}
          onPress={() => { setText(''); setOpen(false); game.showResults([]); }}
          style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="close" size={18} color={color.muted} />
        </Pressable>}
      {!!text && !busy && <Pressable accessibilityRole="button" accessibilityLabel="검색" onPress={run}
        style={{ backgroundColor: color.primary, borderRadius: radius.sm, height: 38, paddingHorizontal: 14, justifyContent: 'center' }}>
        <Text style={{ color: color.onPrimary, fontWeight: '700' }}>검색</Text>
      </Pressable>}
    </Animated.View>
  );
}

export function MapControls({ bottom, follow, gps, accuracy, onFollow, onGps, onAll }: { bottom: number; follow: boolean;
  gps: GpsState; accuracy: number | null; onFollow: () => void; onGps: () => void; onAll?: () => void }) {
  const on = gps !== 'off' && gps !== 'denied' && gps !== 'insecure' && gps !== 'unavailable' && gps !== 'unsupported';
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', right: 14, bottom, gap: 10 }}>
      {onAll && <MapButton icon="users" label="참여자 모두 보기" onPress={onAll} />}
      <MapButton icon="follow" label={follow ? '캐릭터 따라가기 끄기' : '캐릭터 따라가기'} active={follow} onPress={onFollow} />
      <View ref={anchor('gps')} collapsable={false}><MapButton icon="locate" label={on ? '현재 위치 끄기' : '현재 위치 켜기 (실제 여행 모드)'} active={on} onPress={onGps}
        badge={gps === 'on' && accuracy != null ? '±' + Math.round(accuracy) + 'm' : gps === 'asking' || gps === 'weak' ? '…' : undefined} /></View>
    </View>
  );
}

/** Preview and replay controls: pause, speed, skip, stop. Shown only while the couple is walking. */
export function SimControls({ stage, top }: { stage: Stage; top: number }) {
  const [state, setState] = useState({ simulating: false, speed: 1, paused: false });
  useEffect(() => stage.subscribe(f => setState(s => (s.simulating === f.simulating && s.speed === f.speed && s.paused === f.paused
    ? s : { simulating: f.simulating, speed: f.speed, paused: f.paused }))), [stage]);
  if (!state.simulating) return null;
  const button = (key: string, child: React.ReactNode, on: boolean, press: () => void, hint: string) => (
    <Pressable key={key} accessibilityRole="button" accessibilityLabel={hint} onPress={press}
      style={{ minWidth: 40, height: 36, paddingHorizontal: 8, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center',
        backgroundColor: on ? color.accent : 'transparent' }}>
      {child}
    </Pressable>
  );
  const label = (text: string, on: boolean) => <Text style={{ color: on ? color.text : '#FFFFFF', fontWeight: '900', fontSize: 13 }}>{text}</Text>;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', top, left: 0, right: 0, alignItems: 'center' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: 'rgba(37,51,46,0.92)', padding: 4,
        borderRadius: radius.md, ...shadow.float }}>
        <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800', paddingHorizontal: 8 }}>이동 미리보기</Text>
        {button('p', <Icon name={state.paused ? 'play' : 'pause'} size={18} color="#FFFFFF" filled={state.paused} />, false,
          () => (state.paused ? stage.resume() : stage.pause()), state.paused ? '계속 재생' : '일시정지')}
        {[1, 2, 4].map(n => button('s' + n, label(n + '×', state.speed === n), state.speed === n, () => stage.setSpeed(n), n + '배속'))}
        {button('k', <Icon name="skip" size={18} color="#FFFFFF" />, false, () => stage.skip(), '도착으로 건너뛰기')}
        {button('x', <Icon name="close" size={18} color="#FFFFFF" />, false, () => stage.stop(), '미리보기 멈추기')}
      </View>
    </View>
  );
}

export function TabBar({ tab, onTab, bottom, badge }: { tab: Tab; onTab: (tab: Tab) => void; bottom: number; badge: number }) {
  return (
    <View accessibilityRole="tablist" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingBottom: bottom,
      backgroundColor: color.surface, borderTopWidth: 1, borderTopColor: color.line, flexDirection: 'row',
      paddingHorizontal: spacing.sm }}>
      {tabs.map(t => {
        const on = t.id === tab;
        return (
          <Pressable key={t.id} ref={anchor('tab-' + t.id)} accessibilityRole="tab" accessibilityLabel={t.label} accessibilityState={{ selected: on }}
            onPress={() => { if (!on) tick(); onTab(t.id); }}
            style={{ flex: 1, height: TAB_HEIGHT, alignItems: 'center', justifyContent: 'center', gap: 2 }}>
            <View style={{ width: 52, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center',
              backgroundColor: on ? color.primarySoft : 'transparent' }}>
              <Icon name={t.icon} size={22} color={on ? color.primaryInk : color.faint} active={on} />
              {t.id === 'quests' && badge > 0 && <View style={{ position: 'absolute', top: -2, right: 4, minWidth: 18, height: 18,
                borderRadius: 9, backgroundColor: color.secondary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4,
                borderWidth: 2, borderColor: color.surface }}>
                <Text style={{ color: '#FFFFFF', fontSize: 10, fontWeight: '800' }}>{badge > 99 ? '99+' : badge}</Text>
              </View>}
            </View>
            <Text style={{ fontSize: 11, fontWeight: on ? '800' : '600', color: on ? color.primaryInk : color.muted }}>{t.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Offline, server waking up, or unreachable: say so instead of an endless spinner. Hidden when all is well. */
export function ConnectionBanner({ queued }: { queued: number }) {
  const offline = useConnection(s => s.offline);
  const server = useConnection(s => s.server);
  const text = connectionMessage({ offline, server }, queued);
  if (!text) return null;
  return <View accessibilityRole="alert" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8,
    borderRadius: 14, backgroundColor: offline ? '#4A4A52' : server === 'waking' ? '#FFF1C9' : '#FFE1DE', ...shadow.float }}>
    {server === 'waking' && !offline ? <ActivityIndicator size="small" color={color.text} />
      : <Icon name={offline ? 'eyeOff' : 'bell'} size={16} color={offline ? '#FFFFFF' : color.text} />}
    <Text style={{ flex: 1, color: offline ? '#FFFFFF' : color.text, fontSize: 12, fontWeight: '800', lineHeight: 17 }}>{text}</Text>
  </View>;
}
