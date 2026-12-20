import { useEffect, useState } from 'react';
import { Linking, Platform, ScrollView, Text, View } from 'react-native';
import { Icon } from '@/components/Icon';
import { PhotoView } from '@/features/collection/Photos';
import { confirmAction as confirm } from '@/lib/dialog';
import { color, spacing, type } from '@/theme/tokens';
import { member, type Category, type Saved } from '@/types/adventure';
import { useGame } from '../game';
import { metres } from '../motion';
import { directionsUrl, reverseAddress } from '../network';
import { categories, type Picked } from '../places';
import { distanceLabel } from '../quests';
import { Btn, Card, Chip, Input, P, Row, Section } from '../ui';
import { QuestLine } from './HomePanel';
import { RecordCard } from './RecordForm';

type Pick = Picked & { address?: string };

export function PlacePanel({ saved, picked, arrived, simulated }: { saved?: string; picked?: Pick; arrived?: boolean; simulated?: boolean }) {
  const game = useGame();
  const place = game.savedPlace(saved);
  if (place) return <SavedPlace key={place.id} place={place} arrived={arrived} simulated={simulated} />;
  if (picked) return <NewPlace key={picked.lat + ',' + picked.lng} picked={picked} />;
  return <P soft>장소를 찾을 수 없어요. 파트너가 삭제했을 수 있어요.</P>;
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
  const me = game.stage.get(game.me)?.point;
  return me && lat != null && lng != null ? metres(me, [lng, lat]) : null;
}

function Facts({ category, address, distance, extra }: { category: Category; address: string; distance: number | null; extra?: string }) {
  const cat = categories[category];
  return <View style={{ gap: 4 }}>
    <Row style={{ flexWrap: 'nowrap' }}>
      <View style={{ width: 28, height: 28, borderRadius: 9, backgroundColor: cat.color, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={cat.icon} size={16} color="#FFFFFF" active />
      </View>
      <Text style={{ color: color.muted, ...type.label }}>{cat.label}{distance != null ? ` · 여기서 ${distanceLabel(distance)}` : ''}</Text>
    </Row>
    {!!address && <Text style={{ color: color.muted, ...type.caption }}>{address}</Text>}
    {!!extra && <Text style={{ color: color.muted, ...type.caption }}>{extra}</Text>}
  </View>;
}

const openDirections = (lat: number, lng: number, name: string) =>
  void Linking.openURL(directionsUrl(lat, lng, name, Platform.OS === 'ios'));

function NewPlace({ picked }: { picked: Pick }) {
  const game = useGame();
  const [name, setName] = useState(picked.name);
  const [category, setCategory] = useState<Category>(picked.category);
  const [busy, setBusy] = useState(false);
  const address = useAddress(picked.lat, picked.lng, picked.address);
  const distance = useDistance(picked.lat, picked.lng);
  const custom = !picked.osm_ref;
  const draft = { ...picked, name: name.trim(), category };
  async function save(then?: (id: string) => void) {
    if (!draft.name) { game.toast('장소 이름을 먼저 정해 주세요'); return; }
    setBusy(true);
    try {
      const id = await game.saveSpot(draft);
      if (!id) return;
      if (then) then(id); else { game.toast('여행 지도에 추가했어요'); game.open({ type: 'place', saved: id }); }
    } finally { setBusy(false); }
  }
  return <>
    {custom ? <>
      <Input label="장소 이름" value={name} maxLength={80} placeholder="예: 강가 벤치, 숙소 앞 골목" onChangeText={setName} autoFocus />
      <Row>{(Object.keys(categories) as Category[]).map(c => (
        <Chip key={c} icon={categories[c].icon} label={categories[c].label} active={category === c} onPress={() => setCategory(c)} />
      ))}</Row>
    </> : <Text style={{ color: color.text, ...type.display }}>{picked.name}</Text>}
    <Facts category={category} address={address} distance={distance} extra={custom ? '지도에서 직접 고른 지점' : '© OpenStreetMap'} />
    {!game.ready ? <P soft>여행을 선택하면 이 장소를 저장하고 퀘스트를 만들 수 있어요.</P> : <>
      <Row>
        <Btn grow label="퀘스트 만들기" icon="flag" disabled={busy || !draft.name}
          onPress={() => save(id => game.open({ type: 'quest-edit', saved: id }, 'full'))} />
        <Btn grow tone="plain" label="여행에 추가" icon="plus" disabled={busy || !draft.name} onPress={() => save()} />
      </Row>
      <Row>
        <Btn grow small tone="sky" label="목적지로" icon="navigate" disabled={busy || !draft.name}
          onPress={() => save(id => void game.headTo({ name: draft.name, lat: picked.lat, lng: picked.lng, saved: id }))} />
        <Btn grow small tone="plain" label="지도 앱 길찾기" icon="external" onPress={() => openDirections(picked.lat, picked.lng, draft.name || '목적지')} />
      </Row>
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
  const located = place.lat != null && place.lng != null;
  const address = useAddress(place.lat, place.lng);
  const distance = useDistance(place.lat, place.lng);
  const visits = data.visits.filter(v => v.saved_id === place.id);
  const mineVisited = visits.some(v => v.user_id === game.me);
  const quests = data.quests.filter(q => q.saved_id === place.id);
  const records = data.experiences.filter(e => e.saved_id === place.id);
  const photos = data.photos.filter(p => p.saved_id === place.id);
  const canDelete = place.created_by === game.me || trip.owner_id === game.me;

  return <>
    {arrived && <Card tone="butter">
      <P bold>{title}에 {simulated ? '미리 도착했어요' : '도착했어요'}</P>
      {!mineVisited ? <>
        <P soft>{simulated ? '실제로 와 있다면 실제 방문으로, 미리 둘러본 것이라면 가상 방문으로 남겨요. 가상 방문은 경험치가 없어요.'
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
    <View style={{ gap: 6 }}>
      <Text style={{ color: color.text, ...type.display }}>{title}</Text>
      <Facts category={place.category} address={address} distance={distance}
        extra={visits.length ? '방문 ' + visits.map(v => member(data, v.user_id) + (v.simulated ? '(가상)' : '')).join(', ')
          : '아직 아무도 방문하지 않았어요'} />
    </View>
    <Row>
      {located && <Btn grow label="목적지로" icon="navigate" disabled={game.stage.busy}
        onPress={() => void game.headTo({ name: title, lat: place.lat!, lng: place.lng!, saved: place.id,
          quest: quests.find(q => q.status === 'NOT_STARTED' || q.status === 'IN_PROGRESS') })} />}
      <Btn grow tone="plain" label="퀘스트 추가" icon="plus" onPress={() => game.open({ type: 'quest-edit', saved: place.id }, 'full')} />
    </Row>
    <Row>
      {located && <Btn grow small tone="plain" label="지도 앱 길찾기" icon="external" onPress={() => openDirections(place.lat!, place.lng!, title)} />}
      {!mineVisited && !arrived && <Btn grow small tone="plain" label="도착 기록" icon="pin" disabled={busy}
        onPress={() => confirm('도착을 기록할까요?', '위치 확인 없이 방문 스탬프를 찍어요.', () => void game.arrive(place.id, false))} />}
      <Btn grow small tone="plain" label="기록 쓰기" icon="edit"
        onPress={() => game.open({ type: 'record', saved: place.id, kind: categories[place.category].record }, 'full')} />
    </Row>

    <Section title={`이 장소의 퀘스트 ${quests.length}`}>
      {quests.length ? quests.map(q => <QuestLine key={q.id} quest={q} />) : <P soft>여기서 하고 싶은 일을 퀘스트로 남겨요. 여러 개 만들 수 있어요.</P>}
    </Section>
    {records.length > 0 && <Section title={`남긴 기록 ${records.length}`}>
      {records.map(r => <RecordCard key={r.id} record={r} />)}
    </Section>}

    <Row>
      <Btn small tone="plain" label={place.favorite ? '관심 해제' : '관심 장소'} icon="heart" disabled={busy}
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
