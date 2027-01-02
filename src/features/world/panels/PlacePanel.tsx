import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Image, Linking, Platform, Pressable, ScrollView, View } from 'react-native';
import { Text } from '@/components/Text';
import { Icon } from '@/components/Icon';
import { anchor } from '@/features/tutorial/anchors';
import { PhotoView } from '@/features/collection/Photos';
import { confirmAction as confirm } from '@/lib/dialog';
import { remember } from '@/services/offline';
import { color, radius, spacing, type } from '@/theme/tokens';
import { validDate } from '@/features/trips/model';
import { member, type Category, type PlaceStatus, type QuestType, type Saved } from '@/types/adventure';
import { useGame } from '../game';
import { metres } from '../motion';
import { directionsUrl, reverseAddress } from '../network';
import { useSpot } from '../useSpot';
import { useDraft } from '../drafts';
import { tripDays } from '../stays';
import { photoKey, placeInfo, suggestions, type PlaceInfo } from '../place-info';
import { categories, type Picked } from '../places';
import { distanceLabel, duplicateOf, phaseOf, questKey, questTypes } from '../quests';
import { Btn, Card, Chip, Clock, Fold, Input, P, Row, Section } from '../ui';
import { askOf } from '../asks';
import { QuestLine } from './HomePanel';
import { AskCard, PlaceChat, useMates } from './PlaceAsk';
import { RecordCard } from './RecordForm';

type Pick = Picked & { address?: string };

export function PlacePanel({ saved, picked, arrived, simulated }: { saved?: string; picked?: Pick; arrived?: boolean; simulated?: boolean }) {
  const game = useGame();
  const place = game.savedPlace(saved);
  if (place) return <SavedPlace key={place.id} place={place} arrived={arrived} simulated={simulated} />;
  if (picked) return <NewPlace key={picked.lat + ',' + picked.lng} picked={picked} />;
  return <P soft>장소를 찾을 수 없어요. 다른 메이트가 삭제했을 수 있어요.</P>;
}

/** Address from the search result, or looked up once when the sheet opens. */
function useAddress(lat: number | null, lng: number | null, known?: string) {
  const [address, setAddress] = useState(known ?? '');
  useEffect(() => {
    if (known || lat == null || lng == null) return;
    const controller = new AbortController();
    reverseAddress(lat, lng, controller.signal).then(setAddress).catch(() => {});
    return () => controller.abort();
  }, [lat, lng, known]);
  return address;
}

function useDistance(lat: number | null, lng: number | null) {
  const game = useGame();
  const me = game.stage.here();
  return me && lat != null && lng != null ? metres(me, [lng, lat]) : null;
}

function Facts({ category, address, distance, extra, bare }: { category: Category; address: string; distance: number | null; extra?: string;
  bare?: boolean }) {
  const cat = categories[category];
  return <View style={{ gap: 4 }}>
    {!bare && <Row style={{ flexWrap: 'nowrap' }}>
      <View style={{ width: 28, height: 28, borderRadius: 9, backgroundColor: cat.color, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={cat.icon} size={16} color="#FFFFFF" active />
      </View>
      <Text style={{ color: color.muted, ...type.label }}>{cat.label}{distance != null ? ` · 여기서 ${distanceLabel(distance)}` : ''}</Text>
    </Row>}
    {!!address && <Text style={{ color: color.muted, ...type.caption }}>{address}</Text>}
    {!!extra && <Text style={{ color: color.muted, ...type.caption }}>{extra}</Text>}
  </View>;
}

/**
 * The top of a place sheet: the open-data photo when one exists, otherwise a calm block in the
 * category's colour. Nothing here is invented: no photo means no photo.
 */
function Hero({ title, category, image, visited, favorite }: { title: string; category: Category; image: string | null;
  visited: boolean; favorite: boolean }) {
  const cat = categories[category];
  return <View style={{ height: image ? 140 : 92, borderRadius: radius.lg + 2, overflow: 'hidden', backgroundColor: cat.color + '2A',
    justifyContent: 'flex-end' }}>
    {image ? <Image source={{ uri: image }} accessibilityLabel={`${title} 사진`} resizeMode="cover"
      style={{ position: 'absolute', width: '100%', height: '100%' }} />
      : <View style={{ position: 'absolute', right: -18, top: -18, opacity: 0.22 }}><Icon name={cat.icon} size={150} color={cat.color} active /></View>}
    {!!image && <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 96, backgroundColor: 'rgba(20,28,25,0.42)' }} />}
    <View style={{ position: 'absolute', top: 12, left: 12, flexDirection: 'row', gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, height: 26, paddingHorizontal: 9, borderRadius: 9,
        backgroundColor: image ? 'rgba(255,255,255,0.92)' : color.surface }}>
        <Icon name={cat.icon} size={13} color={cat.color} active />
        <Text style={{ color: color.text, fontSize: 12, fontWeight: '700' }}>{cat.label}</Text>
      </View>
      {visited && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, height: 26, paddingHorizontal: 9, borderRadius: 9,
        backgroundColor: color.primary }}>
        <Icon name="check" size={13} color="#FFFFFF" active />
        <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700' }}>방문함</Text>
      </View>}
    </View>
    {favorite && <View style={{ position: 'absolute', top: 12, right: 12, width: 30, height: 30, borderRadius: 10,
      backgroundColor: image ? 'rgba(255,255,255,0.92)' : color.surface, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name="heart" size={16} color={color.secondary} active filled />
    </View>}
    <Text numberOfLines={2} accessibilityRole="header" style={{ margin: 14, color: image ? '#FFFFFF' : color.text, fontSize: 23, lineHeight: 29,
      fontWeight: '800', letterSpacing: -0.6 }}>{title}</Text>
  </View>;
}

/** Three quiet figures under the hero, read from the trip's own data. */
function Stats({ items }: { items: [string, string][] }) {
  return <View style={{ flexDirection: 'row', backgroundColor: color.surface, borderRadius: radius.lg, paddingVertical: 12 }}>
    {items.map(([label, value], i) => <View key={label} style={{ flex: 1, alignItems: 'center', gap: 2,
      borderLeftWidth: i ? 1 : 0, borderLeftColor: color.line }}>
      <Text numberOfLines={1} style={{ color: color.text, fontSize: 17, fontWeight: '800', letterSpacing: -0.3 }}>{value}</Text>
      <Text style={{ color: color.muted, ...type.caption }}>{label}</Text>
    </View>)}
  </View>;
}

const openDirections = (lat: number, lng: number, name: string) =>
  void Linking.openURL(directionsUrl(lat, lng, name, Platform.OS === 'ios'));

/** Open-data description of a mapped place; nothing is fetched for points the user drew. */
function useInfo(place: { name: string | null; lat: number | null; lng: number | null; osm_ref: string | null }) {
  const enabled = !!place.name && place.lat != null && place.lng != null && !!place.osm_ref;
  return useQuery({
    queryKey: ['place-info', place.osm_ref, place.name, place.lat, place.lng], enabled, staleTime: Infinity, gcTime: 3600000,
    retry: 1, queryFn: async ({ signal }) => {
      const info = await placeInfo({ name: place.name!, lat: place.lat!, lng: place.lng!, osm_ref: place.osm_ref }, signal);
      // Quest rows show the destination's photo without fetching anything themselves.
      remember(photoKey(place.osm_ref!), info.summary?.image ?? undefined);
      return info;
    },
  });
}

function About({ info, loading, hero }: { info?: PlaceInfo; loading: boolean; hero?: boolean }) {
  if (loading) return <Text style={{ color: color.muted, ...type.caption }}>어떤 곳인지 찾는 중…</Text>;
  if (!info) return null;
  const rows: [string, string][] = [];
  if (info.kind) rows.push(['flag', info.kind]);
  if (info.hours) rows.push(['clock', info.hours]);
  if (info.phone) rows.push(['users', info.phone]);
  if (!info.summary && !info.tagline && !rows.length && !info.website) return null;
  return <View style={{ gap: spacing.sm, backgroundColor: color.surface, borderRadius: radius.lg, padding: spacing.md }}>
    {!hero && !!info.summary?.image && <Image source={{ uri: info.summary.image }} accessibilityLabel={`${info.summary.title} 사진`}
      resizeMode="cover" style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: radius.md, backgroundColor: color.line }} />}
    <Text style={{ color: color.text, ...type.heading }}>어떤 곳인가요</Text>
    {!!info.tagline && <Text style={{ color: color.text, ...type.body, fontWeight: '700' }}>{info.tagline}</Text>}
    {!!info.summary && <Text style={{ color: color.text, ...type.body, lineHeight: 22 }}>{info.summary.text}</Text>}
    {rows.map(([icon, text]) => <View key={icon} style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
      <Icon name={icon} size={16} color={color.muted} />
      <Text style={{ flex: 1, color: color.muted, ...type.label }}>{text}</Text>
    </View>)}
    <Row>
      {info.website && <Btn small tone="plain" icon="external" label="웹사이트" onPress={() => void Linking.openURL(info.website!)} />}
      {info.summary && <Btn small tone="plain" icon="external" label="위키백과에서 더 보기" onPress={() => void Linking.openURL(info.summary!.url)} />}
    </Row>
    <Text style={{ color: color.muted, ...type.caption }}>
      {info.summary ? `출처: 위키백과(${info.summary.lang}) CC BY-SA · ` : ''}OpenStreetMap 기여자</Text>
  </View>;
}

/** One-tap quests that fit this kind of place. */
function QuickQuests({ category, info, taken, busy, onPick }: { category: Category; info?: PlaceInfo; taken?: string[];
  busy: boolean; onPick: (name: string, kind: QuestType) => void }) {
  const list = suggestions(category, info?.kind ?? null).filter(s => !taken?.some(name => questKey(name) === questKey(s.name)));
  if (!list.length) return null;
  return <View style={{ gap: spacing.sm }}>
    <Text style={{ color: color.muted, ...type.label }}>이런 퀘스트는 어때요? 누르면 바로 만들어져요</Text>
    {list.map(s => <Pressable key={s.name} accessibilityRole="button" accessibilityLabel={`퀘스트 등록: ${s.name}`} disabled={busy}
      onPress={() => onPick(s.name, s.type)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: spacing.md,
        minHeight: 48, paddingHorizontal: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: color.line,
        backgroundColor: pressed ? color.primarySoft : color.surface, opacity: busy ? 0.5 : 1 })}>
      <Icon name={questTypes[s.type].icon} size={18} color={color.primaryInk} />
      <Text style={{ flex: 1, color: color.text, ...type.body, fontWeight: '700' }}>{s.name}</Text>
      <Icon name="plus" size={18} color={color.primaryInk} />
    </Pressable>)}
  </View>;
}

/**
 * What to do with a place, one tap each. The two everyone needs are large and say what they do: ask the mates, or make a quest
 * (pre-filled from the place). The rest sit below, smaller.
 */
function PlaceActions({ saved, picked, name, lat, lng, category, before, busy }: { saved?: string; picked?: Pick; name: string;
  lat: number | null; lng: number | null; category: Category; before?: (then: (id: string) => void) => void; busy?: boolean }) {
  const game = useGame();
  const data = game.ready?.data;
  const mate = data?.members.find(m => m.user_id !== game.me);
  const at = (then: (id: string) => void) => saved ? then(saved) : before?.(then);
  const mates = useMates();
  const place = game.savedPlace(saved), ask = askOf(game.asks, saved);
  // With nobody to ask (or a server that cannot yet), it simply becomes a stop.
  const asking = !!mate && !!game.asks;
  const settled = !data || game.phase === 'COMPLETED' || game.phase === 'CANCELLED' || (asking ? ask?.status === 'open' || ask?.status === 'added'
    : !!place && (place.status ?? 'wish') !== 'wish' && place.status !== 'held');
  const quick = (kind?: QuestType, to?: string) => game.open({ type: 'quest-quick', saved, picked: saved ? undefined : picked, kind, to }, 'half');
  const items: { label: string; hint: string; icon: string; run: () => void; hide?: boolean; mark?: string }[] = [
    { label: asking ? '여기 어때?' : '들를 곳에 추가', hint: asking ? `${mates}에게 물어보기` : '이번 여행에서 들르기', icon: asking ? 'users' : 'pin',
      mark: 'sheet:place-go', hide: settled, run: () => at(id => asking ? game.open({ type: 'ask', saved: id }, 'half') : void game.addStop(id)) },
    { label: '퀘스트 만들기', hint: '여기서 할 일 정하기', icon: 'plus', mark: 'sheet:place-quest', run: () => quick() },
  ];
  const extra: { label: string; icon: string; run: () => void; hide?: boolean }[] = [
    { label: '묵을곳으로 정하기', icon: 'bed', hide: category !== 'stay', run: () => game.open(saved ? { type: 'stay', saved } : { type: 'stay', picked }, 'half') },
    { label: '일정에 추가', icon: 'itinerary', run: () => at(id => game.open({ type: 'schedule', saved: id }, 'half')) },
    { label: '걸어가는 길 보기', icon: 'route', hide: lat == null || lng == null, run: () => at(id => void game.headTo({ name: name || '목적지',
      lat: lat!, lng: lng!, saved: id, quest: data?.quests.find(q => q.saved_id === id && (q.status === 'NOT_STARTED' || q.status === 'IN_PROGRESS')) })) },
    { label: '길찾기', icon: 'external', hide: lat == null || lng == null, run: () => openDirections(lat!, lng!, name || '목적지') },
    { label: '같이 할 퀘스트 제안', icon: 'share', hide: !mate, run: () => quick(undefined, mate!.user_id) },
  ].filter(i => !i.hide);
  // Choosing a quest's place: making the quest is the obvious next tap.
  const lead = game.picking === 'quest' || settled ? '퀘스트 만들기' : items[0]!.label;
  return <View accessibilityRole="toolbar" style={{ gap: spacing.sm }}>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
      {items.filter(i => !i.hide).map(item => { const on = item.label === lead;
        return <Pressable key={item.label} ref={item.mark ? anchor(item.mark) : undefined} accessibilityRole="button" accessibilityLabel={item.label} disabled={busy}
          onPress={item.run} style={({ pressed }) => ({ flexGrow: 1, flexBasis: '45%', minHeight: 68, borderRadius: radius.md, alignItems: 'center',
            justifyContent: 'center', gap: 2, paddingHorizontal: 8, backgroundColor: on ? color.primary : pressed ? color.primarySoft : color.surface,
            borderWidth: on ? 0 : 1, borderColor: color.lineStrong, opacity: busy ? 0.5 : 1 })}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Icon name={item.icon} size={19} color={on ? color.onPrimary : color.text} active={on} />
            <Text style={{ color: on ? color.onPrimary : color.text, fontSize: 16, fontWeight: '800' }}>{item.label}</Text></View>
          <Text numberOfLines={1} style={{ color: on ? color.onPrimary : color.muted, fontSize: 12, fontWeight: '600' }}>{item.hint}</Text>
        </Pressable>; })}
    </View>
    {extra.length > 0 && <Row>{extra.map(item => <Chip key={item.label} icon={item.icon} label={item.label} onPress={item.run} />)}</Row>}
  </View>;
}

const CHECK_IN = '묵을곳 체크인하기';

/** Create a quest at a saved place straight from a suggestion. */
async function quickQuest(game: ReturnType<typeof useGame>, saved: string, name: string, kind: QuestType) {
  const result = await game.ready?.act('quest_create', { name, description: '', kind: 'SUB', priority: 3, reward: 100,
    saved_id: saved, day: null, category: kind });
  if (!result) return false;
  if (result.id) game.questAdded(result.id, name, result.queued);
  return true;
}

function NewPlace({ picked }: { picked: Pick }) {
  const game = useGame();
  // A point tapped on the map gets its name and address from open map data; both can be changed.
  const spot = useSpot(picked);
  const [typed, setTyped] = useDraft<string | null>(`place:${picked.lat},${picked.lng}:name`, null);
  const [kind, setCategory] = useDraft<Category | null>(`place:${picked.lat},${picked.lng}:category`, null);
  const name = typed ?? spot.name;
  const category = kind ?? (picked.name ? picked.category : spot.category ?? picked.category);
  const [busy, setBusy] = useState(false);
  const address = spot.address;
  const distance = useDistance(picked.lat, picked.lng);
  const custom = !picked.osm_ref && !picked.name;
  const draft = { ...picked, name: name.trim(), category, address };
  const info = useInfo(picked);
  async function save(then?: (id: string) => void) {
    if (!draft.name) { game.toast('장소 이름을 먼저 정해 주세요'); return; }
    setBusy(true);
    try {
      const id = await game.saveSpot(draft);
      if (!id) return;
      // A place to stay opens the 묵을곳 sheet: dates, times and the quests it can start, each only if ticked.
      // (Before 202612260001 there is no 묵을곳 sheet: the check-in quest is added as before.)
      if (category === 'stay' && !then) {
        if ((game.ready?.data.schema ?? 0) >= 4) { game.open({ type: 'stay', saved: id }, 'full'); return; }
        if (!duplicateOf(game.ready?.data.quests ?? [], CHECK_IN, id)) await quickQuest(game, id, CHECK_IN, 'visit');
      }
      if (then) then(id); else { game.toast('여행 지도에 추가했어요'); game.open({ type: 'place', saved: id }); }
    } finally { setBusy(false); }
  }
  return <>
    {custom ? <>
      <Input label="장소 이름" value={name} maxLength={80} placeholder={spot.loading ? '이름을 찾는 중…' : '예: 강가 벤치, 묵을곳 앞 골목'} onChangeText={setTyped} />
    </> : <Text style={{ color: color.text, ...type.display }}>{picked.name}</Text>}
    {!custom && <Facts category={category} address={address} distance={distance} />}
    {!game.ready ? <P soft>여행을 선택하면 이 장소를 저장하고 퀘스트를 만들 수 있어요.</P> : <>
      {!!draft.name && <PlaceActions picked={draft} name={draft.name} lat={picked.lat} lng={picked.lng} category={category} busy={busy}
        before={then => void save(then)} />}
      {custom && <><Facts category={category} address={address} distance={distance} />
        <Row>{(Object.keys(categories) as Category[]).map(c => (
        <Chip key={c} icon={categories[c].icon} label={categories[c].label} active={category === c} onPress={() => setCategory(c)} />
      ))}</Row>
      </>}
      {!!draft.name && <QuickQuests category={category} info={info.data} busy={busy}
        onPick={(quest, kind) => void save(async id => { await quickQuest(game, id, quest, kind); })} />}
      <About info={info.data} loading={info.isFetching && !info.data} />
      <Btn small tone="plain" label="여행 지도에 저장만 하기" icon="heart" disabled={busy || !draft.name} onPress={() => save()} />
    </>}
  </>;
}

function SavedPlace({ place, arrived, simulated }: { place: Saved; arrived?: boolean; simulated?: boolean }) {
  const game = useGame();
  const ready = game.ready!;
  const { data, trip, busy, act } = ready;
  const [editing, setEditing] = useState(false);
  const [label, setLabel] = useState(place.label ?? '');
  const [category, setCategory] = useState(place.category);
  const title = place.label || place.name || '저장 장소';
  const address = useAddress(place.lat, place.lng);
  const distance = useDistance(place.lat, place.lng);
  const visits = data.visits.filter(v => v.saved_id === place.id);
  const mineVisited = visits.some(v => v.user_id === game.me);
  const quests = data.quests.filter(q => q.saved_id === place.id);
  const records = data.experiences.filter(e => e.saved_id === place.id);
  const photos = data.photos.filter(p => p.saved_id === place.id);
  const canDelete = place.created_by === game.me || trip.owner_id === game.me;
  const info = useInfo(place);
  const [adding, setAdding] = useState(false);
  const ask = askOf(game.asks, place.id), done = game.phase === 'COMPLETED' || game.phase === 'CANCELLED';

  return <>
    {arrived && <Card tone="butter">
      <P bold>{title}에 {simulated ? '미리 도착했어요' : '도착했어요'}</P>
      {!mineVisited ? <>
        <P soft>{simulated ? '실제로 와 있다면 실제 방문으로, 미리 둘러본 것이라면 가상 방문으로 남겨요. 가상 방문은 점수가 없어요.'
          : '도착을 기록하면 스탬프가 찍혀요.'}</P>
        <Row>
          <Btn grow small tone="mint" label="실제로 왔어요" icon="pin" disabled={busy} onPress={() => void game.arrive(place.id, false)} />
          {simulated && <Btn grow small tone="plain" label="가상 방문으로" disabled={busy} onPress={() => void game.arrive(place.id, true)} />}
        </Row>
      </> : <P soft>방문 스탬프가 찍혀 있어요. 아래 퀘스트를 완료해 보세요.</P>}
    </Card>}
    {photos.length > 0 && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
      {photos.map(p => <PhotoView key={p.id} photo={p} thumb />)}
    </ScrollView>}
    <Hero title={title} category={place.category} image={info.data?.summary?.image ?? null} visited={mineVisited}
      favorite={!!place.favorite} />
    {ask && !done && <AskCard key={ask.id} place={place} ask={ask} />}
    <PlaceActions saved={place.id} name={title} lat={place.lat} lng={place.lng} category={place.category} />
    <Section title={`이 장소의 퀘스트 ${quests.length}`}>
      {quests.map(q => <QuestLine key={q.id} quest={q} />)}
      <QuickQuests category={place.category} info={info.data} taken={quests.map(q => q.name)} busy={busy || adding}
        onPick={async (name, kind) => { setAdding(true); try { await quickQuest(game, place.id, name, kind); } finally { setAdding(false); } }} />
    </Section>
    <View style={{ gap: 6 }}>
      <Facts bare category={place.category} address={address} distance={null}
        extra={visits.length ? '방문 ' + visits.map(v => member(data, v.user_id) + (v.simulated ? '(가상)' : '')).join(', ')
          : undefined} />
    </View>
    <Stats items={[
      ['거리', distance != null ? distanceLabel(distance) : '—'],
      ['퀘스트', `${quests.filter(q => phaseOf(q, data.visits) === 'done').length}/${quests.length}`],
      [place.planned_time ? '계획 시간' : '방문', place.planned_time ? place.planned_time.slice(0, 5) : `${visits.length}명`],
    ]} />
    <About info={info.data} loading={info.isFetching && !info.data} hero />
    <Row>
      {!mineVisited && !arrived && <Btn grow small tone="plain" label="도착 기록" icon="pin" disabled={busy}
        onPress={() => confirm('도착을 기록할까요?', '위치를 켜고 장소 근처에 있으면 실제 도착으로, 아니면 방문 도장만 찍어요. 이 장소의 퀘스트는 실제 도착해야 완료돼요.', () => void game.arrive(place.id, false))} />}
      <Btn grow small tone="plain" label="기록 쓰기" icon="edit"
        onPress={() => game.open({ type: 'record', saved: place.id, kind: categories[place.category].record }, 'full')} />
    </Row>

    {(data.schema ?? 0) >= 4 && <Fold title="함께 계획하기" hint="날짜, 가고 싶은 이유, 비용, 댓글"><PlanCard key={place.id + ':' + (place.revision ?? 0)} place={place} /></Fold>}
    {records.length > 0 && <Section title={`남긴 기록 ${records.length}`}>
      {records.map(r => <RecordCard key={r.id} record={r} />)}
    </Section>}

    <Row>
      <Btn small tone="plain" label={place.favorite ? '가고 싶은 곳에서 빼기' : '가고 싶은 곳에 추가'} icon="heart" disabled={busy}
        onPress={() => act('place', { id: place.id, label: place.label ?? '', favorite: !place.favorite })} />
      <Btn small tone="plain" label="이름·분류" icon="edit" onPress={() => setEditing(!editing)} />
      {canDelete && <Btn small tone="plain" label="삭제" icon="trash" disabled={busy} onPress={() =>
        confirm('장소를 삭제할까요?', '방문·일정 기록이 있는 장소는 지울 수 없어요.', async () => {
          if (await act('spot_delete', { id: place.id })) game.setTab('map');
        })} />}
    </Row>
    {editing && <Card>
      <Input label="우리끼리 부르는 이름" value={label} maxLength={80} onChangeText={setLabel} />
      <Row>{(Object.keys(categories) as Category[]).map(c => (
        <Chip key={c} icon={categories[c].icon} label={categories[c].label} active={category === c} onPress={() => setCategory(c)} />
      ))}</Row>
      <Btn label="저장" disabled={busy} onPress={async () => {
        if (await act('place', { id: place.id, label, favorite: place.favorite, category })) setEditing(false);
      }} />
    </Card>}
  </>;
}

const placeStates: { id: PlaceStatus; label: string }[] = [
  { id: 'wish', label: '가고 싶은 곳' }, { id: 'planned', label: '방문 예정' }, { id: 'moving', label: '이동 중' },
  { id: 'visited', label: '방문 완료' }, { id: 'held', label: '보류' },
];

/** Shared plan for a place: status, why, when, cost and memo, with votes and comments. Any member edits; stale edits conflict. */
function PlanCard({ place }: { place: Saved }) {
  const game = useGame();
  const { data, trip, busy, act } = game.ready!;
  const [reason, setReason] = useState(place.reason ?? '');
  const [memo, setMemo] = useState(place.memo ?? '');
  const [day, setDay] = useState(place.planned_day ?? '');
  const [time, setTime] = useState(place.planned_time?.slice(0, 5) ?? '');
  const [cost, setCost] = useState(place.cost != null ? String(place.cost) : '');
  const [currency, setCurrency] = useState(place.cost_currency ?? 'KRW');
  const votes = place.votes ?? [];
  const voted = votes.includes(game.me);
  const dayOk = !day || (validDate(day) && day >= trip.start_date && day <= trip.end_date);
  const timeOk = !time || /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
  const costOk = !cost.trim() || (/^\d+(\.\d{1,3})?$/.test(cost.trim()) && +cost >= 0);
  const changed = reason !== (place.reason ?? '') || memo !== (place.memo ?? '') || day !== (place.planned_day ?? '')
    || time !== (place.planned_time?.slice(0, 5) ?? '') || cost !== (place.cost != null ? String(place.cost) : '')
    || (!!cost && currency !== (place.cost_currency ?? 'KRW'));
  const plan = (changes: Record<string, unknown>) => act('place_plan', { id: place.id, revision: place.revision ?? 1, ...changes });
  return <>
    <Row>{placeStates.map(s => <Chip key={s.id} label={s.label} active={(place.status ?? 'wish') === s.id}
      onPress={() => void plan({ status: s.id })} />)}</Row>
    <Row>
      <Btn small tone={voted ? 'pink' : 'plain'} icon="thumb" label={`가고 싶어요 ${votes.length}`} disabled={busy}
        onPress={() => void act('vote', { saved_id: place.id, on: !voted })} />
      {votes.length > 0 && <P soft>{votes.map(id => id === game.me ? '나' : member(data, id)).join(', ')}</P>}
    </Row>
    <Input label="가고 싶은 이유" value={reason} maxLength={300} onChangeText={setReason} placeholder="예: 야경이 예쁘대요" />
    <Row>
      <Chip label="날짜 미정" active={!day} onPress={() => setDay('')} />
      {tripDays(trip.start_date, trip.end_date).map((d, i) => <Chip key={d} label={`Day ${i + 1} · ${d.slice(5).replace('-', '/')}`} active={day === d} onPress={() => setDay(d)} />)}
    </Row>
    <Clock label="시간 (선택)" value={time} onChange={setTime} />
    <Row style={{ flexWrap: 'nowrap', alignItems: 'flex-end' }}>
      <View style={{ flex: 1 }}><Input label="예상 비용" value={cost} keyboardType="decimal-pad" placeholder="0" onChangeText={setCost} /></View>
      <Row style={{ flexWrap: 'nowrap', paddingBottom: 4 }}>
        {['KRW', 'JPY'].map(c => <Chip key={c} label={c === 'JPY' ? '엔' : '원'} active={currency === c} onPress={() => setCurrency(c)} />)}
      </Row>
    </Row>
    <Input label="메모" value={memo} maxLength={1000} multiline onChangeText={setMemo} />
    {!dayOk && <P soft>정해 둔 날짜가 여행 기간 밖이에요. 날짜를 다시 골라 주세요.</P>}
    {!timeOk && <P soft>시간은 18:30처럼 적어요.</P>}
    <Btn small label="계획 저장" icon="check" disabled={busy || !changed || !dayOk || !timeOk || !costOk}
      onPress={() => void plan({ reason, memo, planned_day: day || null, planned_time: time || null,
        cost: cost.trim() ? cost.trim() : null, cost_currency: cost.trim() ? currency : null })} />
    <P soft>{(place.created_by ? `${place.created_by === game.me ? '내가' : member(data, place.created_by) + '님이'} 추가` : '')
      + (place.updated_by && place.updated_at ? ` · ${place.updated_by === game.me ? '내가' : member(data, place.updated_by) + '님이'} `
        + `${new Date(place.updated_at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}에 수정` : '')}</P>

    {/* While a question about it is open or answered, the talk is on its card. */}
    {!askOf(game.asks, place.id) && <><P bold>이야기 나누기</P><PlaceChat place={place} /></>}
  </>;
}
