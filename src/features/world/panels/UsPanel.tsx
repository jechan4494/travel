import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import { Icon } from '@/components/Icon';
import { anchor } from '@/features/tutorial/anchors';
import { level } from '@/features/gamification/rules';
import { tripToday } from '@/features/trips/model';
import { color, radius, shadow, spacing, type } from '@/theme/tokens';
import { member, placeName, type Category } from '@/types/adventure';
import { CharacterSprite } from '../CharacterSprite';
import { challenges } from '../challenges';
import { avatarOf } from '../characters';
import { stamps } from '../dex';
import { useGame } from '../game';
import { categories } from '../places';
import { Btn, Fold, Meter, P, Pill, Row, Section } from '../ui';
import { InviteCard, JoinRequests, LocationCard, Members, NicknameCard, PrepList, TripHeader, TripManage, WhereCard } from './PartyPanel';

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
    <PrepList />
    <TodayPlan />
    <Members />
    {data.members.length < 2 && trip.owner_id === game.me && (game.phase === 'PLANNING' || game.phase === 'ACTIVE') && <InviteCard lead />}

    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
      <Shortcut icon="itinerary" label="일정표" onPress={() => router.push('/itinerary')} />
      {(data.schema ?? 0) >= 4 && trip.end_date > trip.start_date && <Shortcut icon="bed" label="묵을곳" onPress={() => game.open({ type: 'stay' }, 'full')} />}
      <Shortcut icon="heart" label={`가고 싶은 곳 ${wishes}`} onPress={() => game.open({ type: 'wishes' }, 'full')} />
      <Shortcut icon="memory" label="추억" onPress={() => game.open({ type: 'memories' }, 'full')} />
      <Shortcut icon="expenses" label="경비" onPress={() => router.push('/expenses')} />
      <Shortcut icon="collection" label="도감" onPress={() => game.open({ type: 'dex' }, 'full')} />
    </View>

    <View ref={anchor('sheet:location')} collapsable={false}><LocationCard {...props} /></View>
    <WhereCard />

    <Fold title={`우리의 모험 · Lv.${lv.rank}`} hint={`도전 과제 ${cleared}/${list.length}, 방문한 곳 ${visited.length}, 사진 ${data.photos.length}`}>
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
        <P soft>퀘스트 완료와 실제 방문이 모두의 경험치로 쌓여요.</P>
      </View>
      <Section title={`도전 과제 ${cleared}/${list.length}`}>
        {list.map(c => <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md,
          borderRadius: radius.lg, backgroundColor: c.done ? color.accentSoft : color.surface, borderWidth: 1, borderColor: c.done ? color.accent : color.line }}>
          <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: c.done ? color.accent : color.bg }}>
            <Icon name={c.icon} size={20} color={c.done ? color.text : color.muted} active={c.done} />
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
        {visited.length > 0 && <Row>{visited.map(s => <Pill key={s.place.id} icon={categories[s.place.category].icon} tone="primary"
          label={s.place.label || s.place.name || '장소'} />)}</Row>}
        {data.badges.length > 0 && <Row>{data.badges.map(b => <Pill key={b} icon="trophy" tone="secondary" label={b} />)}</Row>}
      </Section>
    </Fold>
    <Fold title="이 여행에서 쓸 별명" hint="비워 두면 프로필 닉네임이 보여요"><NicknameCard /></Fold>
    <TripManage />
  </>;
}

function Shortcut({ icon, label, onPress }: { icon: string; label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => ({ flexGrow: 1, flexBasis: '30%', minHeight: 72,
    borderRadius: radius.lg, backgroundColor: pressed ? color.primarySoft : color.surface, alignItems: 'center', justifyContent: 'center', gap: 6 })}>
    <Icon name={icon} size={22} color={color.primaryInk} active />
    <Text numberOfLines={1} style={{ color: color.text, ...type.label, fontWeight: '700' }}>{label}</Text>
  </Pressable>;
}

/** Today's stops from the shared itinerary, in order, with a way into the full timeline. */
function TodayPlan() {
  const game = useGame();
  const { data, trip } = game.ready!;
  const today = tripToday(trip);
  const day = today >= trip.start_date && today <= trip.end_date ? today : trip.start_date;
  const items = data.items.filter(i => i.day === day);
  const label = day === today ? '오늘 일정' : '첫날 일정';
  return <Pressable accessibilityRole="button" accessibilityLabel={`${label} 일정표 열기`} onPress={() => router.push('/itinerary')}
    style={{ backgroundColor: color.surface, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md, ...shadow.card }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Text style={{ color: color.text, fontSize: 17, fontWeight: '800', letterSpacing: -0.3 }}>{label}
        <Text style={{ color: color.muted, fontWeight: '600' }}>  {day.slice(5).replace('-', '.')}</Text></Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
        <Text style={{ color: color.primaryInk, ...type.label }}>일정표</Text>
        <Icon name="chevron" size={16} color={color.primaryInk} />
      </View>
    </View>
    {!items.length ? <Text style={{ color: color.muted, ...type.body }}>아직 정한 일정이 없어요. 눌러서 시간을 정해요.</Text>
      : items.slice(0, 4).map((item, i) => <View key={item.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Text style={{ width: 44, color: item.done ? color.faint : color.text, fontSize: 14, fontWeight: '800' }}>{item.starts.slice(0, 5)}</Text>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: item.done ? color.primary : i === items.findIndex(x => !x.done)
          ? color.secondary : color.lineStrong }} />
        <Text numberOfLines={1} style={{ flex: 1, color: item.done ? color.muted : color.text, ...type.body, fontWeight: '600',
          textDecorationLine: item.done ? 'line-through' : 'none' }}>{placeName(data, item.saved_id)}</Text>
      </View>)}
    {items.length > 4 && <Text style={{ color: color.muted, ...type.caption }}>외 {items.length - 4}곳</Text>}
  </Pressable>;
}
