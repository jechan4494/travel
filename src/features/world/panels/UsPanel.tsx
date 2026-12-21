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
import { InviteCard, JoinRequests, PartyPanel, WhereCard } from './PartyPanel';

/** 우리: the couple's shared level, this trip's progress, challenges, stamps and party settings. */
export function UsPanel(props: Parameters<typeof PartyPanel>[0]) {
  const game = useGame();
  if (!game.ready) return <>
    <P soft>여행을 선택하면 둘의 레벨과 도전 과제가 여기에 쌓여요.</P>
    <Btn tone="plain" icon="settings" label="설정" onPress={() => router.push('/settings')} />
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

  return <>
    <JoinRequests />
    <WhereCard />
    {data.members.length < 2 && <InviteCard lead />}
    <View style={{ backgroundColor: color.primarySoft, borderRadius: radius.xl, padding: spacing.lg, gap: spacing.md }}>
      <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end', gap: spacing.sm, height: 110 }}>
        {data.members.slice(0, 2).map((m, i) => {
          const look = avatarOf(m, i);
          return <View key={m.user_id} style={{ alignItems: 'center' }}>
            <CharacterSprite who={look.model} action={props.partners.includes(m.user_id) ? 'walk' : 'idle'}
              facing={i ? 'left' : 'right'} scale={0.62} />
            <Text style={{ color: color.text, ...type.label }}>{member(data, m.user_id)}</Text>
          </View>;
        })}
        {data.members.length < 2 && <View style={{ alignItems: 'center', opacity: 0.5 }}>
          <CharacterSprite who="girl" action="idle" facing="left" scale={0.62} />
          <Text style={{ color: color.muted, ...type.label }}>초대 대기</Text>
        </View>}
      </View>
      <Row style={{ flexWrap: 'nowrap' }}>
        <Text style={{ color: color.text, ...type.title }}>커플 Lv.{lv.rank}</Text>
        <Meter value={lv.fraction} color={color.primary} height={10} />
        <Text style={{ color: color.primaryInk, ...type.label }}>{500 - lv.points} XP 남음</Text>
      </Row>
      <P soft>퀘스트를 완료하고 실제로 방문하면 둘의 경험치가 함께 쌓여요. 같은 완료는 몇 번을 눌러도 한 번만 계산돼요.</P>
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

    <Section title="함께하기">
      <PartyPanel {...props} />
    </Section>
    <Row>
      <Btn small tone="plain" icon="map" label="여행 바꾸기" onPress={() => router.push('/trips')} />
      {trip.owner_id === game.me && <Btn small tone="plain" icon="edit" label="여행 이름 바꾸기"
        onPress={() => router.push({ pathname: '/trip/edit', params: { trip: trip.id } })} />}
      <Btn small tone="plain" icon="settings" label="설정 · 계정" onPress={() => router.push('/settings')} />
    </Row>
  </>;
}

function Stat({ label, value }: { label: string; value: string }) {
  return <View style={{ flex: 1 }}><Card>
    <Text style={{ color: color.text, ...type.title, textAlign: 'center' }}>{value}</Text>
    <Text numberOfLines={1} style={{ color: color.muted, ...type.caption, textAlign: 'center' }}>{label}</Text>
  </Card></View>;
}
