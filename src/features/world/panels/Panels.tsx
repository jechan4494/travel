import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Icon } from '@/components/Icon';
import { anchor } from '@/features/tutorial/anchors';
import { pendingInvite } from '@/features/trips/invite';
import { tripToday } from '@/features/trips/model';
import { color, radius, spacing, type } from '@/theme/tokens';
import type { Quest } from '@/types/adventure';
import { located } from '../dex';
import { rootOf, useGame, type Game, type Panel } from '../game';
import { metres } from '../motion';
import { distanceLabel, journey, needOf, phases, progressOf, type Phase } from '../quests';
import { Meter, Press } from '../ui';
import { DexPanel } from './DexPanel';
import { HomePanel } from './HomePanel';
import { MemoriesPanel } from './MemoriesPanel';
import { PlacePanel } from './PlacePanel';
import { SchedulePanel } from './SchedulePanel';
import { QuestEditor, QuestPanel } from './QuestPanel';
import { RecordForm } from './RecordForm';
import { SearchPanel } from './SearchPanel';
import { QuestThumb } from './QuestThumb';
import { UsPanel } from './UsPanel';
import { WishPanel } from './WishPanel';
import { FriendsPanel } from '@/features/social/Friends';
import { MePanel } from './MePanel';
import { PersonPanel, ProposeHint } from './PersonPanel';
import { QuickQuest } from './QuickQuest';
import { QuestDone, QuestSheet } from './QuestSheet';
import { DayEnd, StayPanel } from './StayPanel';

function titleOf(panel: Panel, game: Pick<Game, 'picking'>) {
  switch (panel.type) {
    case 'search': return game.picking === 'stay' ? '묵을곳 검색' : '장소 검색';
    case 'place': return panel.saved ? '장소' : panel.picked?.name ? '장소' : '새 장소';
    case 'quests': return '퀘스트';
    case 'quest-edit': return panel.quest ? '퀘스트 고치기' : '퀘스트 만들기';
    case 'record': return panel.existing ? '여행 기록' : '오늘의 기록';
    case 'memories': return '추억';
    case 'us': return '여행';
    case 'dex': return '도감';
    case 'wishes': return '가고 싶은 곳';
    case 'trip': return '여행 일정';
    case 'friends': return '친구';
    case 'me': return '마이페이지';
    case 'person': return '여행 메이트';
    case 'quest': return '퀘스트';
    case 'quest-quick': return panel.to ? '퀘스트 제안하기' : '새 퀘스트';
    case 'quest-done': return '퀘스트 완료';
    case 'stay': return panel.picked ? '여기에서 묵을까요?' : '묵을곳';
    case 'schedule': return '일정에 추가';
    case 'day-end': return '오늘의 모험';
    default: return '';
  }
}

/** Header of the bottom sheet: the live quest tracker on the map tab, otherwise a title with back. */
export function SheetHeader({ panel, nearby }: { panel: Panel; nearby: string | null }) {
  const game = useGame();
  if (panel.type === 'home') return <Tracker nearby={nearby} />;
  const root = rootOf[game.tab].type === panel.type;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 4 }}>
      {!root && <Pressable accessibilityRole="button" accessibilityLabel="뒤로" hitSlop={8}
        onPress={game.back}
        style={{ width: 40, height: 40, marginLeft: -8, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="back" color={color.text} />
      </Pressable>}
      <Text accessibilityRole="header" numberOfLines={1} style={{ flex: 1, color: color.text, ...type.title, fontSize: 20 }}>{titleOf(panel, game)}</Text>
      {panel.type === 'quests' && game.ready && <Press label="새 퀘스트 만들기" onPress={() => game.open({ type: 'quest-quick' }, 'half')}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: color.primary, borderRadius: radius.md,
          paddingHorizontal: 14, height: 40 }}>
        <Icon name="plus" size={18} color={color.onPrimary} active />
        <Text style={{ color: color.onPrimary, fontWeight: '700' }}>새 퀘스트</Text>
      </Press>}
    </View>
  );
}

/** Always visible above the tab bar: the quest the couple is on and the one obvious next step. */
function Tracker({ nearby }: { nearby: string | null }) {
  const game = useGame();
  const ready = game.ready;
  const invited = !game.me && !!pendingInvite();
  if (!ready) {
    return <Pressable accessibilityRole="button" onPress={() => game.me ? router.push('/trips') : game.open({ type: 'home' }, 'full')}
      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 84 }}>
      <Badge icon="map" tint={color.primary} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: color.text, ...type.heading }}>{game.me ? '여행을 만들고 친구를 초대해요'
          : invited ? '여행에 초대받았어요' : '함께하는 여행을 시작해요'}</Text>
        <Text style={{ color: color.muted, ...type.caption }}>{game.me ? '새 여행을 만들거나, 친구 탭에서 친구를 추가하거나, 받은 초대를 열어 보세요'
          : invited ? '가입하거나 로그인하면 바로 이어져요' : '로그인하면 친구들과 같은 지도에서 함께 움직여요'}</Text>
      </View>
      <Icon name="chevron" color={color.muted} />
    </Pressable>;
  }
  const { data, trip } = ready;
  const me = game.stage.get(game.me)?.point ?? null;
  const { current, upcoming, rows } = journey(data, me);
  // The same quest the tracker on the map follows, so the two never disagree.
  const lead = rows.find(r => r.quest.id === game.tracked) ?? current ?? upcoming[0];
  const today = tripToday(trip);
  const todays = data.quests.filter(q => q.due === today);
  const all = progressOf(data.quests);
  const day = progressOf(todays);
  const progress = <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
    <Meter value={todays.length ? day.fraction : all.fraction} color={color.secondary} height={7} />
    <Text style={{ color: color.muted, ...type.caption }}>
      {todays.length ? `오늘 ${day.done}/${day.total} · ` : ''}전체 {all.done}/{all.total}</Text>
  </View>;
  if (!lead) {
    return <View style={{ gap: 10, minHeight: 84, justifyContent: 'center' }}>
      <Pressable ref={anchor('quest-first')} accessibilityRole="button" onPress={() => game.startPick('quest')}
        style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Badge icon="sparkle" tint={color.accent} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: color.text, ...type.heading }}>{data.quests.length ? '열린 퀘스트를 모두 끝냈어요' : '첫 퀘스트를 만들어요'}</Text>
          <Text style={{ color: color.muted, ...type.caption }}>지도에서 가고 싶은 장소를 눌러 시작해요</Text>
        </View>
        <Icon name="plus" color={color.text} />
      </Pressable>
      {data.quests.length > 0 && progress}
    </View>;
  }
  const { quest, place } = lead;
  const phase: Phase = lead.phase;
  const away = place && located(place) && me ? metres(me, [place.lng, place.lat]) : null;
  const here = nearby != null && nearby === quest.saved_id;
  // Walking pace of about 4.5 km/h, rounded up: "걸어서 4분".
  const minutes = away != null ? Math.max(1, Math.ceil(away / 75)) : null;
  const eyebrow = here ? '근처에 도착했어요' : phase === 'moving' || phase === 'arrived' ? phases[phase].label : '추적 중인 퀘스트';
  return (
    <Animated.View entering={FadeIn.duration(200)} style={{ gap: 12, minHeight: 84, justifyContent: 'center' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Pressable accessibilityRole="button" accessibilityLabel={`퀘스트 ${quest.name} 열기`} style={{ flex: 1, flexDirection: 'row',
          alignItems: 'center', gap: spacing.md }}
          onPress={() => game.showQuest(quest.id)}>
          <QuestThumb quest={quest} place={place} size={58} />
          <View style={{ flex: 1, gap: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ color: here ? color.primaryInk : color.secondaryInk, ...type.eyebrow }}>
              {eyebrow}{minutes != null && !here ? ` · 걸어서 ${minutes}분` : ''}</Text>
            <Text numberOfLines={1} style={{ color: color.text, fontSize: 18, lineHeight: 24, fontWeight: '800', letterSpacing: -0.4 }}>{quest.name}</Text>
            <Text numberOfLines={1} style={{ color: color.muted, ...type.caption }}>
              {[place ? place.label || place.name : null, away != null ? distanceLabel(away) : null].filter(Boolean).join(' · ')}</Text>
          </View>
        </Pressable>
        <NextStep quest={quest} phase={phase} here={here} />
      </View>
      {progress}
    </Animated.View>
  );
}

/** The single most useful action for the quest's phase. */
export function NextStep({ quest, phase, here }: { quest: Quest; phase: Phase; here?: boolean }) {
  const game = useGame();
  const place = game.savedPlace(quest.saved_id);
  const busy = game.ready?.busy || game.stage.busy;
  const go = () => place && located(place) && game.headTo({ quest, name: place.label || place.name || '장소',
    lat: place.lat, lng: place.lng, saved: place.id });
  let label: string; let icon: string; let press: () => void;
  const need = game.ready ? needOf(quest, game.ready.data, game.me) : null;
  // Arrived only by preview or a manual stamp: the real arrival is still to come.
  if (phase === 'arrived' && need === 'arrival') { label = '도착 확인'; icon = 'pin'; press = () => void (place && game.arrive(place.id, false)); }
  else if (phase === 'arrived') { label = need === 'photo' ? '사진 완료' : '완료'; icon = need === 'photo' ? 'camera' : 'check';
    press = () => void game.complete(quest); }
  // Standing at the place (real GPS) always offers arrival, even if the quest was never started.
  else if (here || (phase === 'moving' && game.live)) {
    label = '도착'; icon = 'pin'; press = () => void (place && game.arrive(place.id, false));
  } else if (phase === 'moving' && game.goal?.quest === quest.id) {
    label = '미리보기'; icon = 'play'; press = () => game.preview();
  } else if (place && located(place)) { label = phase === 'moving' ? '경로' : '목적지로'; icon = 'navigate'; press = () => void go(); }
  else { label = '완료'; icon = 'check'; press = () => void game.complete(quest); }
  const warm = phase === 'arrived' || here;
  return (
    <View style={{ opacity: busy ? 0.45 : 1 }}>
      <Press label={label} disabled={busy} onPress={press} scaleTo={0.93}
        style={{ alignItems: 'center', justifyContent: 'center', gap: 1, minWidth: 64, height: 58, paddingHorizontal: 10,
          borderRadius: radius.md + 2, backgroundColor: warm ? color.secondary : color.primary,
          borderBottomWidth: 3, borderBottomColor: warm ? '#D9773A' : color.primaryInk }}>
        <Icon name={icon} size={20} color={warm ? color.text : color.onPrimary} active filled={icon === 'play'} />
        <Text style={{ color: warm ? color.text : color.onPrimary, fontWeight: '800', fontSize: 12 }}>{label}</Text>
      </Press>
    </View>
  );
}

function Badge({ icon, tint }: { icon: string; tint: string }) {
  return <View style={{ width: 52, height: 52, borderRadius: 17, backgroundColor: tint, alignItems: 'center', justifyContent: 'center' }}>
    <Icon name={icon} size={24} color={tint === color.accent || tint === color.accentSoft ? color.accentInk : color.onPrimary} active />
  </View>;
}

/** Each panel fades in softly when the player switches, instead of a screen change. */
export function Panels(props: Parameters<typeof PanelBody>[0]) {
  const { panel } = props;
  const key = panel.type + ('saved' in panel ? panel.saved ?? '' : '') + ('picked' in panel ? panel.picked?.lat ?? '' : '')
    + (panel.type === 'record' ? panel.existing?.id ?? panel.quest?.id ?? '' : '') + (panel.type === 'quest-edit' ? panel.quest?.id ?? '' : '')
    + (panel.type === 'person' || panel.type === 'quest' || panel.type === 'quest-done' ? panel.id : '')
    + (panel.type === 'quest-quick' ? (panel.kind ?? '') + (panel.to ?? '') + (panel.name ?? '') : '');
  return <Animated.View key={key} entering={FadeIn.duration(180)} style={{ gap: spacing.lg }}><PanelBody {...props} /></Animated.View>;
}

function PanelBody({ panel, ...live }: { panel: Panel; sharing: boolean; setSharing: (on: boolean) => void;
  gpsOn: boolean; setGpsOn: (on: boolean) => void; partners: string[] }) {
  switch (panel.type) {
    case 'home': return <HomePanel />;
    case 'search': return <SearchPanel />;
    case 'place': return <PlacePanel {...panel} />;
    case 'quests': return <QuestPanel />;
    case 'quest-edit': return <QuestEditor quest={panel.quest} saved={panel.saved} />;
    case 'record': return <RecordForm {...panel} />;
    case 'memories': return <MemoriesPanel />;
    case 'us': case 'trip': return <UsPanel {...live} />;
    case 'dex': return <DexPanel />;
    case 'wishes': return <WishPanel />;
    case 'friends': return <FriendsPanel />;
    case 'me': return <MePanel />;
    case 'person': return <><PersonPanel id={panel.id} /><ProposeHint id={panel.id} /></>;
    case 'quest': return <QuestSheet id={panel.id} />;
    case 'quest-quick': return <QuickQuest {...panel} />;
    case 'quest-done': return <QuestDone id={panel.id} />;
    case 'stay': return <StayPanel saved={panel.saved} picked={panel.picked} />;
    case 'schedule': return <SchedulePanel saved={panel.saved} />;
    case 'day-end': return <DayEnd day={panel.day} />;
  }
}
