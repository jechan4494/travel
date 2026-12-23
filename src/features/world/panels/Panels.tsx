import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Icon } from '@/components/Icon';
import { pendingInvite } from '@/features/trips/invite';
import { tripToday } from '@/features/trips/model';
import { color, radius, spacing, type } from '@/theme/tokens';
import type { Quest } from '@/types/adventure';
import { located } from '../dex';
import { rootOf, tabSnap, useGame, type Panel } from '../game';
import { metres } from '../motion';
import { distanceLabel, journey, needOf, phases, progressOf, type Phase } from '../quests';
import { Meter, Pill } from '../ui';
import { DexPanel } from './DexPanel';
import { HomePanel } from './HomePanel';
import { MemoriesPanel } from './MemoriesPanel';
import { PlacePanel } from './PlacePanel';
import { QuestEditor, QuestPanel } from './QuestPanel';
import { RecordForm } from './RecordForm';
import { SearchPanel } from './SearchPanel';
import { QuestThumb } from './QuestThumb';
import { UsPanel } from './UsPanel';
import { WishPanel } from './WishPanel';
import { FriendsPanel } from '@/features/social/Friends';
import { MePanel } from './MePanel';
import { PersonPanel } from './PersonPanel';

function titleOf(panel: Panel) {
  switch (panel.type) {
    case 'search': return '검색 결과';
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
        onPress={() => game.open(rootOf[game.tab], tabSnap[game.tab])}
        style={{ width: 40, height: 40, marginLeft: -8, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="back" color={color.text} />
      </Pressable>}
      <Text accessibilityRole="header" numberOfLines={1} style={{ flex: 1, color: color.text, ...type.title }}>{titleOf(panel)}</Text>
      {panel.type === 'quests' && game.ready && <Pressable accessibilityRole="button" accessibilityLabel="새 퀘스트 만들기"
        onPress={() => game.open({ type: 'quest-edit' }, 'full')}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: color.primary, borderRadius: radius.pill,
          paddingHorizontal: 14, height: 38 }}>
        <Icon name="plus" size={18} color={color.text} active />
        <Text style={{ color: color.text, fontWeight: '800' }}>새 퀘스트</Text>
      </Pressable>}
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
  const { current, upcoming } = journey(data, me);
  const lead = current ?? upcoming[0];
  const today = tripToday(trip);
  const todays = data.quests.filter(q => q.due === today);
  const all = progressOf(data.quests);
  const day = progressOf(todays);
  const progress = <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
    <Meter value={all.fraction} color={color.secondary} height={6} />
    <Text style={{ color: color.muted, ...type.caption }}>
      {todays.length ? `오늘 ${day.done}/${day.total} · ` : ''}전체 {all.done}/{all.total}</Text>
  </View>;
  if (!lead) {
    return <View style={{ gap: 10, minHeight: 84, justifyContent: 'center' }}>
      <Pressable accessibilityRole="button" onPress={() => game.open({ type: 'quest-edit' }, 'full')}
        style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Badge icon="sparkle" tint={color.accent} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: color.text, ...type.heading }}>{data.quests.length ? '열린 퀘스트를 모두 끝냈어요' : '첫 퀘스트를 만들어요'}</Text>
          <Text style={{ color: color.muted, ...type.caption }}>장소를 검색하거나 지도를 길게 눌러 시작해요</Text>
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
  return (
    <Animated.View entering={FadeIn.duration(200)} style={{ gap: 10, minHeight: 84, justifyContent: 'center' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Pressable accessibilityRole="button" accessibilityLabel={`퀘스트 ${quest.name} 열기`} style={{ flex: 1, flexDirection: 'row',
          alignItems: 'center', gap: spacing.md }}
          onPress={() => place ? game.open({ type: 'place', saved: place.id }) : game.setTab('quests')}>
          <QuestThumb quest={quest} place={place} size={56} />
          <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Pill label={here ? '근처 도착' : current ? phases[phase].label : '다음 목적지'} tone={here ? 'accent' : phases[phase].tone} />
              {away != null && <Text style={{ color: color.muted, ...type.caption }}>{distanceLabel(away)}</Text>}
            </View>
            <Text numberOfLines={1} style={{ color: color.text, ...type.heading }}>{quest.name}</Text>
            {place && <Text numberOfLines={1} style={{ color: color.muted, ...type.caption }}>{place.label || place.name}</Text>}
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
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={busy} onPress={press}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 5, height: 44, paddingHorizontal: 14,
        borderRadius: radius.pill, backgroundColor: phase === 'arrived' ? color.secondary : color.primary,
        opacity: busy ? 0.45 : pressed ? 0.85 : 1 })}>
      <Icon name={icon} size={18} color={color.text} active filled={icon === 'play'} />
      <Text style={{ color: color.text, fontWeight: '900', fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
}

function Badge({ icon, tint }: { icon: string; tint: string }) {
  return <View style={{ width: 46, height: 46, borderRadius: 16, backgroundColor: tint, alignItems: 'center', justifyContent: 'center' }}>
    <Icon name={icon} size={24} color="#FFFFFF" active />
  </View>;
}

/** Each panel fades in softly when the player switches, instead of a screen change. */
export function Panels(props: Parameters<typeof PanelBody>[0]) {
  const { panel } = props;
  const key = panel.type + ('saved' in panel ? panel.saved ?? '' : '') + ('picked' in panel ? panel.picked?.lat ?? '' : '')
    + (panel.type === 'record' ? panel.existing?.id ?? panel.quest?.id ?? '' : '') + (panel.type === 'quest-edit' ? panel.quest?.id ?? '' : '')
    + (panel.type === 'person' ? panel.id : '');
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
    case 'person': return <PersonPanel id={panel.id} />;
  }
}
