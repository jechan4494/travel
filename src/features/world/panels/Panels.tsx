import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Icon } from '@/components/Icon';
import { pendingInvite } from '@/features/trips/invite';
import { color, radius, spacing, type } from '@/theme/tokens';
import { rootOf, useGame, type Game, type Panel } from '../game';
import { NowCard } from '../NowCard';
import { Press } from '../ui';
import { DexPanel } from './DexPanel';
import { HomePanel } from './HomePanel';
import { MemoriesPanel } from './MemoriesPanel';
import { AskSheet } from './PlaceAsk';
import { PlacePanel } from './PlacePanel';
import { SchedulePanel } from './SchedulePanel';
import { BriefingPanel } from './Briefing';
import { ExplorePanel } from './Explore';
import { PlanView, StopPanel, StopsPanel, StylePanel } from './StopPanels';
import { QuestEditor, QuestPanel } from './QuestPanel';
import { RecordForm } from './RecordForm';
import { SearchPanel } from './SearchPanel';
import { UsPanel } from './UsPanel';
import { WishPanel } from './WishPanel';
import { FriendsPanel } from '@/features/social/Friends';
import { MePanel } from './MePanel';
import { InviteCard, JoinRequests, LocationPanel } from './PartyPanel';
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
    case 'location': return '메이트와 위치';
    case 'invite': return '메이트 초대';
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
    case 'ask': return '여기 어때?';
    case 'schedule': return panel.item ? '일정 변경' : '일정에 추가';
    case 'stop': return '일정';
    case 'stops': return '다른 목적지 선택';
    case 'plan-view': return '지도에서 볼 일정';
    case 'briefing': return '오늘의 여행 브리핑';
    case 'explore': return '새로운 장소 탐험';
    case 'style': return '여행 방식';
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
        style={{ width: 44, height: 44, marginLeft: -10, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="back" color={color.text} />
      </Pressable>}
      <Text accessibilityRole="header" numberOfLines={1} style={{ flex: 1, color: color.text, ...type.title, fontSize: 20 }}>{titleOf(panel, game)}</Text>
      {panel.type === 'quests' && game.ready && <Press label="새 퀘스트 만들기" onPress={() => game.open({ type: 'quest-quick' }, 'half')}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: color.primary, borderRadius: radius.md,
          paddingHorizontal: 14, height: 44 }}>
        <Icon name="plus" size={18} color={color.onPrimary} active />
        <Text style={{ color: color.onPrimary, fontWeight: '700' }}>새 퀘스트</Text>
      </Press>}
    </View>
  );
}

/** Always visible above the tab bar: what to do now. */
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
  return <NowCard nearby={nearby} />;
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
    + (panel.type === 'stay' ? panel.quests ?? '' : '') + (panel.type === 'record' ? panel.existing?.id ?? panel.quest?.id ?? '' : '') + (panel.type === 'quest-edit' ? panel.quest?.id ?? '' : '')
    + (panel.type === 'person' || panel.type === 'quest' || panel.type === 'quest-done' || panel.type === 'stop' ? panel.id : '') + (panel.type === 'schedule' ? panel.item ?? '' : '')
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
    case 'location': return <LocationPanel {...live} />;
    case 'invite': return <><JoinRequests /><InviteCard lead /></>;
    case 'dex': return <DexPanel />;
    case 'wishes': return <WishPanel />;
    case 'friends': return <FriendsPanel />;
    case 'me': return <MePanel />;
    case 'person': return <><PersonPanel id={panel.id} /><ProposeHint id={panel.id} /></>;
    case 'quest': return <QuestSheet id={panel.id} />;
    case 'quest-quick': return <QuickQuest {...panel} />;
    case 'quest-done': return <QuestDone id={panel.id} />;
    case 'stay': return <StayPanel saved={panel.saved} picked={panel.picked} quests={panel.quests} />;
    case 'ask': return <AskSheet saved={panel.saved} />;
    case 'schedule': return <SchedulePanel saved={panel.saved} item={panel.item} />;
    case 'stop': return <StopPanel id={panel.id} />;
    case 'stops': return <StopsPanel />;
    case 'plan-view': return <PlanView />;
    case 'briefing': return <BriefingPanel />;
    case 'explore': return <ExplorePanel />;
    case 'style': return <StylePanel />;
    case 'day-end': return <DayEnd day={panel.day} />;
  }
}
