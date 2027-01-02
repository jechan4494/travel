// 새로운 장소 탐험: real places around here that fit the hour. They are only candidates until someone picks one.
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';
import { Icon } from '@/components/Icon';
import { Text } from '@/components/Text';
import { nextBooked } from '@/features/itinerary/order';
import { nameFrom, usePlaceNames } from '@/features/places/usePlace';
import { tripClock } from '@/features/trips/picks';
import { color, radius, spacing, type } from '@/theme/tokens';
import { placeName } from '@/types/adventure';
import { located } from '../dex';
import { useGame } from '../game';
import { useNow } from '../LocationChip';
import { metres, type LngLat } from '../motion';
import { choose, gridOf, hourOf, kindsFor, tagsFor, words } from '../nearby';
import { around } from '../network';
import { categories, plainRef, type Picked } from '../places';
import { distanceLabel } from '../quests';
import { Btn, Empty, Failed, Loading, P, Press, Section } from '../ui';

export function ExplorePanel() {
  const game = useGame(), { journey, ready } = game, now = useNow(60_000);
  // Where I was when I opened this or asked again: the list does not shuffle while I read it.
  const [from, setFrom] = useState<LngLat | null>(() => (game.live ? game.stage.here() : null) ?? game.center ?? game.stage.here());
  const [turn, setTurn] = useState(0);
  const clock = tripClock(ready?.trip.timezone ?? 'UTC', new Date(now)), hour = hourOf(clock), at = from && gridOf(from);
  const query = useQuery({ queryKey: ['around', at?.join(), hour], enabled: !!at, staleTime: 6 * 3_600_000, gcTime: 6 * 3_600_000, retry: 1, placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      const look = (km: number) => Promise.all(kindsFor(hour).map(kind => around(at!, tagsFor(kind), km, signal)));
      const near = (await look(1)).flat();
      return near.length >= 8 ? near : (await look(5)).flat();
    } });
  const data = ready?.data;
  const refs = (ids: Set<string>) => new Set((data?.places ?? []).filter(p => ids.has(p.id) && p.osm_ref).map(p => plainRef(p.osm_ref!)));
  const beenIds = new Set((data?.visits ?? []).filter(v => v.user_id === game.me && !v.simulated).map(v => v.saved_id)), planned = new Set(journey.items.map(i => i.saved_id));
  const list = from && query.data ? choose(query.data, from, hour, refs(beenIds), refs(planned), 8, turn) : [];
  const names = usePlaceNames(list.map(p => p.osm_ref));
  if (!ready || !data) return <P soft>여행을 선택하면 주변 장소를 찾을 수 있어요.</P>;
  const booked = nextBooked(data.items, journey.today, clock);
  const wishes = from ? data.places.filter(located).filter(p => p.favorite && !beenIds.has(p.id) && !planned.has(p.id) && metres(from, [p.lng, p.lat]) < 3000)
    .sort((a, b) => metres(from, [a.lng, a.lat]) - metres(from, [b.lng, b.lat])).slice(0, 4) : [];
  const show = (p: Picked) => { game.focus([p.lng, p.lat], 17); game.open({ type: 'place', picked: p }, 'half'); };
  return <>
    <View style={{ gap: 2 }}>
      <Text style={{ color: color.text, ...type.body, fontWeight: '800' }}>{words[hour]}에 가기 좋은 곳 · {clock}</Text>
      <P soft>{game.live ? '지금 있는 곳 근처예요.' : '지도에서 보고 있는 곳 근처예요.'} 고르기 전에는 일정에 들어가지 않아요.</P>
    </View>
    {booked && <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center', backgroundColor: color.accentSoft, borderRadius: radius.lg, padding: spacing.md }}>
      <Icon name="clock" size={18} color={color.accentInk} active />
      <Text style={{ flex: 1, color: color.text, ...type.caption, fontWeight: '700' }}>다음 예약 {booked.item.starts!.slice(0, 5)} {placeName(data, booked.item.saved_id)}까지 {booked.minutes >= 60 ? `${Math.floor(booked.minutes / 60)}시간 ` : ''}{booked.minutes % 60}분 남았어요</Text></View>}
    {wishes.length > 0 && <Section title="가까운 가고 싶은 곳">{wishes.map(p => <Line key={p.id} name={p.label || p.name || '장소'} icon="star" tint="#FFC93C" hint={`${categories[p.category].label} · 직선 ${distanceLabel(metres(from!, [p.lng, p.lat]))}`}
      onPress={() => { game.focus([p.lng, p.lat], 17); game.open({ type: 'place', saved: p.id }, 'half'); }} />)}</Section>}
    {!from ? <Empty icon="map" title="지도에서 둘러볼 곳을 먼저 보여 주세요" /> : query.isPending ? <Loading rows={4} /> : query.isError && !query.data ? <Failed title="주변 장소를 불러오지 못했어요" busy={query.isFetching} onRetry={() => void query.refetch()} />
      : list.length ? <Section title="새로운 장소">{list.map(p => { const name = nameFrom(names, p.osm_ref, p.name) ?? p.name, been = !!p.osm_ref && refs(beenIds).has(plainRef(p.osm_ref));
        return <Line key={p.osm_ref ?? p.name} name={name} sub={name !== p.name ? p.name : undefined} icon={categories[p.category].icon} tint={categories[p.category].color}
          hint={`${categories[p.category].label} · 직선 ${distanceLabel(metres(from, [p.lng, p.lat]))}${been ? ' · 가 본 곳' : ''}`} onPress={() => show(p)} />; })}</Section>
        : <Empty icon="search" title="근처에서 알맞은 곳을 찾지 못했어요" hint="지도를 옮긴 다음 다시 찾아보세요." />}
    <View style={{ flexDirection: 'row', gap: spacing.sm }}>
      <Btn grow small tone="mint" icon="sync" label="다른 곳 보기" disabled={query.isFetching || !list.length} onPress={() => setTurn(turn + 1)} />
      <Btn grow small tone="plain" icon="pin" label={game.live ? '지금 위치로 다시' : '지도 위치로 다시'} onPress={() => { setTurn(0); setFrom((game.live ? game.stage.here() : null) ?? game.center); }} />
    </View>
    <P soft>영업 여부는 아직 확인되지 않았어요. 장소를 열면 등록된 영업시간을 볼 수 있어요. © OpenStreetMap 기여자</P>
  </>;
}

function Line({ name, sub, hint, icon, tint, onPress }: { name: string; sub?: string; hint: string; icon: string; tint: string; onPress: () => void }) {
  return <Press label={name} onPress={onPress} scaleTo={0.98} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56 }}>
    <View style={{ width: 38, height: 38, borderRadius: 13, backgroundColor: tint + '33', alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={19} color={color.text} active /></View>
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text numberOfLines={2} style={{ color: color.text, ...type.body, fontWeight: '700' }}>{name}</Text>
      <Text numberOfLines={1} style={{ color: color.muted, ...type.caption }}>{sub ? sub + ' · ' : ''}{hint}</Text></View>
    <Icon name="chevron" size={16} color={color.muted} />
  </Press>;
}
