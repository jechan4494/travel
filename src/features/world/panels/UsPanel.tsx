import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { Icon } from '@/components/Icon';
import { level } from '@/features/gamification/rules';
import { color, radius, spacing, type } from '@/theme/tokens';
import { member, type Category } from '@/types/adventure';
import { CharacterSprite } from '../CharacterSprite';
import { challenges } from '../challenges';
import { avatarOf } from '../characters';
import { stamps } from '../dex';
import { useGame } from '../game';
import { categories } from '../places';
import { progressOf } from '../quests';
import { Btn, Card, Meter, P, Row, Section } from '../ui';
import { InviteCard, JoinRequests, LocationCard, Members, NicknameCard, TripHeader, WhereCard } from './PartyPanel';

/** 여행 일정 tab: the trip, who is in it, location, invites, plans and the shared level and challenges. */
export function UsPanel(props: Parameters<typeof LocationCard>[0]) {
  const game = useGame();
  if (!game.ready) return <>
    <P soft>여행을 고르거나 새로 만들면 일정, 함께하는 사람, 초대가 여기에 모여요.</P>
    <Row>
      <Btn tone="pink" icon="plus" label="새 여행 만들기" onPress={() => router.push('/trip/edit')} />
      <Btn tone="plain" icon="map" label="여행 목록" onPress={() => router.push('/trips')} />
    </Row>
  </>;
  const { data, trip } = game.ready;
  const lv = level(data.xp);
  const progress = progressOf(data.quests);
  const visited = stamps(data).filter(s => !s.simulated);
  const list = challenges(data, trip);
  const cleared = list.filter(c => c.done).length;
  const byCategory = (Object.keys(categories) as Category[]).map(c => ({ c,
    saved: data.places.filter(p => p.category === c).length, visited: visited.filter(s => s.place.category === c).length }))
    .filter(x => x.saved > 0);
  const wishes = data.places.filter(p => (p.status ?? 'wish') === 'wish' || p.favorite).length;

  return <>
    <TripHeader />
    <JoinRequests />
    <Members />
    {data.members.length < 2 && <InviteCard lead />}
    <LocationCard {...props} />
    <WhereCard />

    <Section title="함께 계획하기">
      <Row>
        <Btn small tone="mint" icon="itinerary" label="일정표" onPress={() => router.push('/itinerary')} />
        <Btn small tone="plain" icon="heart" label={`가고 싶은 곳 ${wishes}`} onPress={() => game.open({ type: 'wishes' }, 'full')} />
        <Btn small tone="plain" icon="memory" label="추억" onPress={() => game.open({ type: 'memories' }, 'full')} />
        <Btn small tone="plain" icon="expenses" label="경비" onPress={() => router.push('/expenses')} />
      </Row>
    </Section>

    <View style={{ backgroundColor: color.primarySoft, borderRadius: radius.xl, padding: spacing.lg, gap: spacing.md }}>
      <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end', gap: spacing.sm, minHeight: 100, flexWrap: 'wrap' }}>
        {data.members.slice(0, 6).map((m, i) => {
          const look = avatarOf(m);
          return <View key={m.user_id} style={{ alignItems: 'center' }}>
            <CharacterSprite who={look.model} look={look.look} action={props.partners.includes(m.user_id) ? 'walk' : 'idle'}
              facing={i % 2 ? 'left' : 'right'} scale={data.members.length > 3 ? 0.45 : 0.6} />
            <Text style={{ color: color.text, ...type.label }}>{member(data, m.user_id)}</Text>
          </View>;
        })}
      </View>
      <Row style={{ flexWrap: 'nowrap' }}>
        <Text style={{ color: color.text, ...type.title }}>여행 Lv.{lv.rank}</Text>
        <Meter value={lv.fraction} color={color.primary} height={10} />
        <Text style={{ color: color.primaryInk, ...type.label }}>{500 - lv.points} XP 남음</Text>
      </Row>
      <P soft>퀘스트를 완료하고 실제로 방문하면 모두의 경험치가 함께 쌓여요. 경험치는 서버에서 확인하고, 같은 완료는 한 번만 계산돼요.</P>
    </View>

    <View style={{ flexDirection: 'row', gap: spacing.sm }}>
      <Stat label="달성률" value={Math.round(progress.fraction * 100) + '%'} />
      <Stat label="방문 장소" value={String(visited.length)} />
      <Stat label="기록" value={String(data.experiences.length)} />
      <Stat label="사진" value={String(data.photos.length)} />
    </View>

    <Section title={`도전 과제 ${cleared}/${list.length}`}>
      {list.map(c => <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md,
        borderRadius: radius.lg, backgroundColor: c.done ? color.accentSoft : color.surface, borderWidth: 1,
        borderColor: c.done ? color.accent : color.line }}>
        <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center',
          backgroundColor: c.done ? color.accent : color.bg }}>
          <Icon name={c.done ? c.icon : c.icon} size={20} color={c.done ? color.text : color.muted} active={c.done} />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ color: color.text, ...type.body, fontWeight: '800' }}>{c.name}</Text>
          <Text style={{ color: color.muted, ...type.caption }}>{c.detail}</Text>
          {!c.done && c.goal > 1 && <Row style={{ flexWrap: 'nowrap' }}><Meter value={c.value / c.goal} color={color.secondary} height={6} />
            <Text style={{ color: color.muted, ...type.caption }}>{c.value}/{c.goal}</Text></Row>}
        </View>
        {c.done && <Icon name="check" color={color.accentInk} active />}
      </View>)}
    </Section>

    <Section title={`${trip.city} 탐험 기록`}>
      {byCategory.length ? byCategory.map(x => <Row key={x.c} style={{ flexWrap: 'nowrap' }}>
        <Icon name={categories[x.c].icon} size={18} color={categories[x.c].color} active />
        <Text style={{ width: 56, color: color.text, ...type.label }}>{categories[x.c].label}</Text>
        <Meter value={x.visited / x.saved} color={categories[x.c].color} height={8} />
        <Text style={{ color: color.muted, ...type.caption, width: 40, textAlign: 'right' }}>{x.visited}/{x.saved}</Text>
      </Row>) : <P soft>장소를 저장하고 방문하면 분류별로 얼마나 둘러봤는지 보여요.</P>}
      {visited.length > 0 && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {visited.map(s => <View key={s.place.id} accessibilityLabel={(s.place.label || s.place.name) + ' 스탬프'}
          style={{ width: 54, height: 54, borderRadius: 27, borderWidth: 2, borderStyle: 'dashed', borderColor: color.primary,
            alignItems: 'center', justifyContent: 'center', backgroundColor: color.surface }}>
          <Icon name={categories[s.place.category].icon} size={18} color={color.primaryInk} active />
          <Text numberOfLines={1} style={{ fontSize: 9, fontWeight: '800', color: color.primaryInk, maxWidth: 46 }}>
            {s.place.label || s.place.name}</Text>
        </View>)}
      </View>}
      {data.badges.length > 0 && <Row>{data.badges.map(b => <View key={b} style={{ flexDirection: 'row', alignItems: 'center', gap: 4,
        backgroundColor: color.secondarySoft, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 5 }}>
        <Icon name="trophy" size={14} color={color.secondaryInk} /><Text style={{ color: color.secondaryInk, ...type.label }}>{b}</Text>
      </View>)}</Row>}
      <Btn small tone="plain" icon="collection" label="음식·관광·쇼핑 도감" onPress={() => game.open({ type: 'dex' }, 'full')} />
    </Section>

    <NicknameCard />
    {data.members.length >= 2 && <InviteCard />}
    <Row>
      <Btn small tone="plain" icon="map" label="여행 바꾸기" onPress={() => router.push('/trips')} />
      <Btn small tone="plain" icon="plus" label="새 여행" onPress={() => router.push('/trip/edit')} />
    </Row>
  </>;
}

function Stat({ label, value }: { label: string; value: string }) {
  return <View style={{ flex: 1 }}><Card>
    <Text style={{ color: color.text, ...type.title, textAlign: 'center' }}>{value}</Text>
    <Text numberOfLines={1} style={{ color: color.muted, ...type.caption, textAlign: 'center' }}>{label}</Text>
  </Card></View>;
}
