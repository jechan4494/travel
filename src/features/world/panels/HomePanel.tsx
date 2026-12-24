import { router } from 'expo-router';
import { ActivityIndicator, Image, Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import { Icon } from '@/components/Icon';
import { Account } from '@/features/auth/Account';
import { pendingInvite } from '@/features/trips/invite';
import { tripToday } from '@/features/trips/model';
import { configured } from '@/services/api';
import { cloud } from '@/lib/cloud';
import { color, radius, spacing, type } from '@/theme/tokens';
import type { Quest } from '@/types/adventure';
import { located } from '../dex';
import { useGame } from '../game';
import { straight, type LngLat } from '../motion';
import { distanceLabel, journey, phaseOf, phases, planLine } from '../quests';
import { scene } from '../sprite-assets';
import { QuestThumb } from './QuestThumb';
import { Btn, Card, P, Pill, Row, Section } from '../ui';
import { NextStep } from './Panels';
import { JoinRequests, WhereCard } from './PartyPanel';
import { WishNews, wishesOf } from './WishPanel';
import { useMyRequests } from '@/features/trips/joins';

/** Map tab, expanded: today's plan, where to go next and the current destination. */
export function HomePanel() {
  const game = useGame();
  const { me, ready, state } = game;
  const waiting = useMyRequests().data ?? [];
  if (!cloud || !configured) return <Card tone="butter">
    <P bold>서버 연결 설정이 필요해요</P>
    <P soft>.env의 Supabase 주소·공개 키와 FastAPI 주소(EXPO_PUBLIC_API_URL)를 확인하세요.</P>
  </Card>;
  if (!me) return <>
    {!pendingInvite() && <Image source={scene} accessibilityLabel="벚꽃 아래의 두 사람" resizeMode="cover"
      style={{ width: '100%', aspectRatio: 1.6, borderRadius: radius.lg }} />}
    {pendingInvite() ? <Card tone="pink">
      <P bold>여행에 초대받았어요</P>
      <P soft>{'처음이면 아래 ‘회원가입’으로 계정을 만들고, 계정이 있으면 로그인하세요. 로그인하는 순간 함께하는 여행으로 바로 들어가요.'}</P>
    </Card> : <View style={{ gap: 4 }}>
      <Text style={{ color: color.text, ...type.display }}>함께 완성하는 여행 지도</Text>
      <P soft>지도에서 장소를 고르고, 하고 싶은 일을 퀘스트로 만들고, 다녀온 곳을 함께 기록해요.</P>
    </View>}
    <Account />
  </>;
  if (!state.trip) return waiting.length ? <Card tone="butter">
    <P bold>참여 승인을 기다리는 중이에요</P>
    <P soft>{waiting.map(r => `「${r.name}」`).join(', ')} 여행을 만든 사람이 승인하면 바로 열려요. 이 화면을 열어 두면 자동으로 들어가요.</P>
  </Card> : <Card tone="mint">
    <P bold>첫 여행을 시작해요</P>
    <P soft>여행을 만들거나, 친구가 보낸 초대 링크나 코드를 열면 같은 여행으로 들어가요.</P>
    <Btn label="여행 만들기 · 참여하기" icon="plus" onPress={() => router.push('/trips')} />
  </Card>;
  if (!ready) return state.query.isError
    ? <Btn label="여행을 불러오지 못했어요 · 다시 시도" tone="plain" onPress={() => state.query.refetch()} />
    : <ActivityIndicator color={color.primary} />;
  const { data, trip } = ready;
  const today = tripToday(trip);
  const todays = data.quests.filter(q => q.due === today);
  const { upcoming } = journey(data, game.stage.get(me)?.point ?? null);
  const plan = planLine(data);
  const goal = game.goal;

  function previewPlan() {
    if (plan.length < 2) return;
    // Walk the whole plan in order: straight hops between places (a plan, not a road route).
    const path: LngLat[] = plan.flatMap((p, i) => i ? straight(plan[i - 1]!, p, 24).slice(1) : [p]);
    const ids = game.stage.frame().actors.filter(a => a.me || a.mode !== 'gps').map(a => a.id);
    game.stage.place(ids, plan[0]!);
    game.focus(plan[0]!, 15);
    game.open({ type: 'home' }, 'peek');
    setTimeout(() => game.stage.travel(ids, path, () => game.toast('계획한 경로를 모두 둘러봤어요')), 700);
  }

  return <>
    <JoinRequests />
    <WishNews />
    <WhereCard />
    <Row style={{ flexWrap: 'nowrap' }}>
      <Pill label={game.live ? '실제 여행 모드' : '여행 계획 모드'} tone={game.live ? 'secondary' : 'accent'}
        icon={game.live ? 'locate' : 'route'} />
      <Text style={{ flex: 1, color: color.muted, ...type.caption }}>
        {game.live ? '내 위치로 거리와 도착을 확인해요' : '오른쪽 위치 버튼을 켜면 실제 위치로 움직여요'}</Text>
    </Row>

    {goal && <Card tone="pink">
      <Row style={{ flexWrap: 'nowrap' }}>
        <Icon name="navigate" color={color.primaryInk} />
        <View style={{ flex: 1 }}>
          <P bold>{goal.name}</P>
          <P soft>{goal.routed ? '도보 경로' : '직선 계획선'} · {distanceLabel(goal.metres)}</P>
        </View>
      </Row>
      <Row>
        {!game.live && <Btn grow small label="캐릭터 이동 미리보기" icon="play" disabled={game.stage.busy} onPress={game.preview} />}
        {goal.saved && <Btn grow small tone="plain" label="도착 처리" icon="pin" onPress={() => void game.arrive(goal.saved!, !game.live)} />}
        <Btn small tone="plain" label="해제" onPress={game.clearGoal} />
      </Row>
      {!game.live && <P soft>미리보기 도착은 가상 방문으로 남고 경험치가 없어요.</P>}
    </Card>}

    <Section title={`오늘의 일정 · ${today.slice(5).replace('-', '/')}`}>
      {todays.length ? todays.map(q => <QuestLine key={q.id} quest={q} />)
        : <P soft>오늘로 날짜를 정한 퀘스트가 없어요. 퀘스트에서 방문 날짜를 정하면 여기에 모여요.</P>}
      {data.items.filter(i => i.day === today).map(i => (
        <Row key={i.id} style={{ flexWrap: 'nowrap' }}>
          <Icon name="clock" size={18} color={color.muted} />
          <P soft>{i.starts.slice(0, 5)} · {data.places.find(p => p.id === i.saved_id)?.label
            || data.places.find(p => p.id === i.saved_id)?.name || '장소'}{i.memo ? ' · ' + i.memo : ''}</P>
        </Row>
      ))}
    </Section>

    <Section title="다음 목적지" right={plan.length > 1 && <Btn small tone="sky" label="경로 미리보기" icon="route"
      disabled={game.stage.busy} onPress={previewPlan} />}>
      {upcoming.length ? upcoming.slice(0, 4).map(r => <QuestLine key={r.quest.id} quest={r.quest} />)
        : <P soft>방문 예정인 퀘스트가 없어요.</P>}
      <P soft>지도 위 청록 점선은 계획한 방문 순서, 코랄 점선은 목적지까지 가는 길, 파란 실선은 실제로 걸은 길이에요.</P>
    </Section>

    {state.queue.length > 0 && <Card tone="butter">
      <Row style={{ flexWrap: 'nowrap' }}><Icon name="wifiOff" color={color.accentInk} />
        <P>{state.queue.length}건이 연결을 기다리고 있어요. 다시 연결되면 한 번만 반영돼요.</P></Row>
    </Card>}

    <Row>
      <Btn small tone="lilac" icon="heart" label={`가고 싶은 곳 ${wishesOf(data.places).length}`}
        onPress={() => game.open({ type: 'wishes' }, 'full')} />
      <Btn small tone="plain" icon="plus" label="퀘스트 만들기" onPress={() => game.open({ type: 'quest-edit' }, 'full')} />
      <Btn small tone="plain" icon="calendar" label="일정표" onPress={() => router.push('/itinerary')} />
      <Btn small tone="plain" icon="expenses" label="경비" onPress={() => router.push('/expenses')} />
    </Row>
    <P soft>지도에서 가게 아이콘을 누르거나 빈 곳을 길게 누르면(컴퓨터는 오른쪽 클릭) 나만의 장소를 만들 수 있어요.</P>
  </>;
}

/** One quest as a compact row: type, name, place, phase and its next step. */
export function QuestLine({ quest }: { quest: Quest }) {
  const game = useGame();
  const data = game.ready!.data;
  const place = game.savedPlace(quest.saved_id);
  const phase = phaseOf(quest, data.visits);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: color.surface,
      borderRadius: radius.lg, padding: spacing.md, borderWidth: 1, borderColor: color.line }}>
      <Pressable accessibilityRole="button" accessibilityLabel={quest.name} style={{ flex: 1, flexDirection: 'row', gap: spacing.md,
        alignItems: 'center' }} onPress={() => {
          if (place && located(place)) game.focus([place.lng, place.lat], 17);
          game.open(place ? { type: 'place', saved: place.id } : { type: 'quest-edit', quest }, 'half');
        }}>
        <QuestThumb quest={quest} place={place} />
        <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
          <Text numberOfLines={2} style={{ color: color.text, ...type.body, fontWeight: '700' }}>{quest.name}</Text>
          <Row style={{ flexWrap: 'nowrap' }}>
            <Pill label={phases[phase].label} tone={phases[phase].tone} />
            {place && <Text numberOfLines={1} style={{ flexShrink: 1, color: color.muted, ...type.caption }}>{place.label || place.name}</Text>}
          </Row>
        </View>
      </Pressable>
      {phase !== 'done' && phase !== 'held' && <NextStep quest={quest} phase={phase} />}
    </View>
  );
}
