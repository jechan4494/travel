// Screen chrome around the map: top bar (trip, day, couple, search), map tools,
// travel preview controls and the four-tab bar.
import { router } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { Text } from '@/components/Text';
import { Icon } from '@/components/Icon';
import { anchor } from '@/features/tutorial/anchors';
import { tripDay } from '@/features/trips/model';
import { phaseLabels, phaseOf, type Trip } from '@/features/trips/model';
import { useCalm } from '@/lib/calm';
import { color, motion, radius, shadow } from '@/theme/tokens';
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
const dateRange = (start: string, end: string) => start === end ? shortDate(start) : start.slice(0, 7) === end.slice(0, 7)
  ? `${shortDate(start)}–${+end.slice(8, 10)}` : `${shortDate(start)}–${shortDate(end)}`;

export function TopBar({ top, trip, heroes, level, unread, below }: { top: number; trip: Trip | undefined; heroes: Hero[];
  /** My own level; null on a server without travellers. */
  level: number | null; unread: number;
  /** Under the row: the state of my position. */
  below?: ReactNode }) {
  const phase = trip ? phaseOf(trip) : null;
  const game = useGame();
  // Below 390 points the trip name needs the room: the party button shows two faces and no level.
  const width = useWindowDimensions().width;
  const compact = width < 390;
  const faces = width < 350 ? 1 : compact ? 2 : 3;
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
              {dateRange(trip.start_date, trip.end_date)}{width < 350 ? '' : ` · ${trip.city}`}</Text>}
          </View>
          {width >= 350 && <Icon name="down" size={16} color={color.faint} />}
        </Press>
        <View style={{ flex: 1 }} />
        <Press label={`참여자 ${heroes.length}명${level ? ` · 내 레벨 ${level}` : ''}. 메이트와 위치 보기`} onPress={() => game.ready ? game.open({ type: 'location' }, 'half') : game.focusAll()} scaleTo={0.94}
          style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: color.surface, borderRadius: radius.lg,
            paddingLeft: 5, paddingRight: compact ? 5 : 10, height: 52, gap: 6, ...shadow.float }}>
          <View style={{ flexDirection: 'row' }}>
            {heroes.slice(0, faces).map((h, i) => (
              <View key={h.id} style={{ width: 36, height: 36, borderRadius: 13, marginLeft: i ? (compact ? -16 : -12) : 0, borderWidth: 2,
                borderColor: color.surface, backgroundColor: h.me ? color.accentSoft : color.secondarySoft, overflow: 'hidden',
                alignItems: 'center', justifyContent: 'center' }}>
                <Portrait model={h.model} look={h.look} mood={h.live ? 'happy' : 'basic'} size={34} />
                {h.live && <View style={{ position: 'absolute', right: 1, bottom: 1, width: 9, height: 9, borderRadius: 5,
                  backgroundColor: '#3CC48A', borderWidth: 1.5, borderColor: '#FFFFFF' }} />}
              </View>
            ))}
          </View>
          {heroes.length > faces && <Text style={{ color: color.muted, fontSize: 12, fontWeight: '800' }}>
            +{heroes.length - faces}</Text>}
          {!compact && heroes.length < 3 && level != null && <Text style={{ color: color.primaryInk, fontSize: 12, fontWeight: '800' }}>Lv.{level}</Text>}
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
      <ConnectionBanner queued={game.ready?.queue?.length ?? 0} />
      {below}
    </View>
  );
}

/** Three things at most, within reach of the thumb: search, and where I am. Pressing my position again brings the map back to me. */
export function MapControls({ bottom, follow, gps, accuracy, onSearch, onGps }: { bottom: number; follow: boolean;
  gps: GpsState; accuracy: number | null; onSearch: () => void; onGps: () => void }) {
  const on = gps === 'on' || gps === 'weak' || gps === 'asking';
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', right: 12, bottom, gap: 10 }}>
      <View ref={anchor('search')} collapsable={false}><MapButton icon="search" label="장소 검색 열기" onPress={onSearch} /></View>
      <View ref={anchor('gps')} collapsable={false}><MapButton icon="locate" label={on ? '내 위치로 이동' : '현재 위치 켜기 (실제 여행 모드)'} active={on && follow} onPress={onGps}
        badge={gps === 'on' && accuracy != null && accuracy > 30 ? '±' + Math.round(accuracy) + 'm' : gps === 'asking' || gps === 'weak' ? '…' : undefined} /></View>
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
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: 'rgba(23,35,58,0.92)', padding: 4,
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

/** The bottom menu: a floating bar whose one marker glides to the tab that was pressed. Names always show. */
export function TabBar({ tab, onTab, bottom, badge, open }: { tab: Tab; onTab: (tab: Tab) => void; bottom: number; badge: number;
  /** No sheet above it: the map shows around the bar. */ open: boolean }) {
  const [width, setWidth] = useState(0);
  const calm = useCalm(), cell = width / tabs.length, at = tabs.findIndex(t => t.id === tab);
  const x = useSharedValue(0), placed = useRef(false);
  useEffect(() => {
    if (!cell) return;
    x.set(calm || !placed.current ? at * cell : withSpring(at * cell, motion.spring));
    placed.current = true;
  }, [x, at, cell, calm]);
  const marker = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingBottom: bottom + 6, paddingHorizontal: 12,
      backgroundColor: open ? 'transparent' : color.bg }}>
      <View testID="tab-bar" accessibilityRole="tablist" style={{ height: TAB_HEIGHT - 6, width: '100%', maxWidth: 480, alignSelf: 'center', padding: 4, borderRadius: 22,
        backgroundColor: color.surface, borderWidth: 1, borderColor: color.line, ...shadow.float }}>
        <View style={{ flex: 1, flexDirection: 'row' }} onLayout={e => setWidth(e.nativeEvent.layout.width)}>
          {cell > 0 && <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, bottom: 0, width: cell, borderRadius: 17, backgroundColor: color.primarySoft }, marker]} />}
          {tabs.map(t => {
            const on = t.id === tab;
            return (
              <Pressable key={t.id} ref={anchor('tab-' + t.id)} testID={'menu-' + t.label} accessibilityRole="tab" accessibilityLabel={t.label} aria-selected={on}
                onPress={() => { if (!on) tick(); onTab(t.id); }}
                style={({ pressed }) => ({ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 1, transform: [{ scale: pressed && !calm ? 0.94 : 1 }] })}>
                <View style={{ width: 40, height: 23, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name={t.icon} size={21} color={on ? color.primary : color.muted} active={on} />
                  {t.id === 'quests' && badge > 0 && <View style={{ position: 'absolute', top: -4, right: -2, minWidth: 18, height: 18,
                    borderRadius: 9, backgroundColor: color.secondaryInk, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4,
                    borderWidth: 2, borderColor: color.surface }}>
                    <Text style={{ color: '#FFFFFF', fontSize: 10, lineHeight: 13, fontWeight: '800' }}>{badge > 99 ? '99+' : badge}</Text>
                  </View>}
                </View>
                <Text numberOfLines={1} style={{ fontSize: 11, lineHeight: 15, fontWeight: on ? '800' : '600', color: on ? color.primaryInk : color.muted }}>{t.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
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
      : <Icon name={offline ? 'wifiOff' : 'bell'} size={16} color={offline ? '#FFFFFF' : color.text} />}
    <Text style={{ flex: 1, color: offline ? '#FFFFFF' : color.text, fontSize: 13, fontWeight: '800', lineHeight: 18 }}>{text}</Text>
  </View>;
}
