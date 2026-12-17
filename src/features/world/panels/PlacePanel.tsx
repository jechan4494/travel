import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { PhotoView } from '@/features/collection/Photos';
import { canVisit, distance } from '@/features/checkin/distance';
import { confirmAction as confirm } from '@/lib/dialog';
import { currentLocation, type GeoProblem } from '@/services/geo';
import { member, type Category, type Saved } from '@/types/adventure';
import { useGame } from '../game';
import { gpsMessage } from '../live';
import { metres } from '../motion';
import { categories, type Picked } from '../places';
import { Btn, Card, Chip, H, Input, P, Row } from '../ui';
import { QuestCard } from './QuestPanel';
import { RecordCard } from './RecordForm';

export function PlacePanel({ saved, picked, arrived, simulated }: { saved?: string; picked?: Picked; arrived?: boolean; simulated?: boolean }) {
  const game = useGame();
  const place = game.savedPlace(saved);
  if (place) return <SavedPlace place={place} arrived={arrived} simulated={simulated} />;
  if (picked) return <NewPlace picked={picked} arrived={arrived} />;
  return <P soft>장소를 찾을 수 없어요. 다른 멤버가 삭제했을 수 있어요.</P>;
}

function NewPlace({ picked, arrived }: { picked: Picked; arrived?: boolean }) {
  const game = useGame();
  const [name, setName] = useState(picked.name);
  const [category, setCategory] = useState<Category>(picked.category);
  const [busy, setBusy] = useState(false);
  const custom = !picked.osm_ref;
  const draft = { ...picked, name: name.trim(), category };
  async function save(then?: (id: string) => void) {
    if (!draft.name) { game.toast('장소 이름을 먼저 정해 주세요'); return; }
    setBusy(true);
    try {
      const id = await game.saveSpot(draft);
      if (!id) return;
      if (then) then(id); else { game.toast('📌 지도에 저장했어요'); game.open({ type: 'place', saved: id }); }
    } finally { setBusy(false); }
  }
  if (!game.ready) return <P soft>여행을 선택하면 이 장소를 저장하고 퀘스트를 만들 수 있어요.</P>;
  return <>
    {arrived && <Card tone="butter"><P bold>🎉 도착했어요! 저장하고 이야기를 남겨 보세요.</P></Card>}
    {custom ? <>
      <P soft>지도에서 고른 지점이에요. 이름을 붙여 나만의 장소로 만들어요.</P>
      <Input label="장소 이름" value={name} maxLength={80} placeholder="예: 강가 벤치, 숙소 앞 골목" onChangeText={setName} />
    </> : <>
      <H>{categories[picked.category].emoji} {picked.name}</H>
      <P soft>{categories[picked.category].label} · OpenStreetMap</P>
    </>}
    <Row>{(Object.keys(categories) as Category[]).map(c => (
      <Chip key={c} label={categories[c].emoji + ' ' + categories[c].label} active={category === c} onPress={() => setCategory(c)} />
    ))}</Row>
    <Row>
      <Btn grow label="📌 저장" disabled={busy || !draft.name} onPress={() => save()} />
      <Btn grow tone="sky" label="🧭 여기로 이동" disabled={!draft.name}
        onPress={() => game.travelTo({ name: draft.name, lat: picked.lat, lng: picked.lng, picked: draft })} />
    </Row>
    <Row>
      <Btn grow tone="butter" label="📜 퀘스트 만들기" disabled={busy || !draft.name}
        onPress={() => save(id => game.open({ type: 'quest-edit', saved: id }))} />
      <Btn grow tone="mint" label="✍️ 기록 남기기" disabled={busy || !draft.name}
        onPress={() => save(id => game.open({ type: 'record', saved: id, kind: categories[category].record }))} />
    </Row>
  </>;
}

function SavedPlace({ place, arrived, simulated }: { place: Saved; arrived?: boolean; simulated?: boolean }) {
  const game = useGame();
  const ready = game.ready!;
  const { data, trip, busy, act } = ready;
  const [editing, setEditing] = useState(false);
  const [label, setLabel] = useState(place.label ?? '');
  const [category, setCategory] = useState(place.category);
  const [measuring, setMeasuring] = useState(false);
  const title = place.label || place.name || '저장 장소';
  const cat = categories[place.category];
  const visits = data.visits.filter(v => v.saved_id === place.id);
  const mineVisited = visits.some(v => v.user_id === game.me);
  const quests = data.quests.filter(q => q.saved_id === place.id);
  const records = data.experiences.filter(e => e.saved_id === place.id);
  const placePhotos = data.photos.filter(p => p.saved_id === place.id);
  const located = place.lat != null && place.lng != null;
  const me = game.stage.get(game.me);
  const away = located && me ? metres(me.point, [place.lng!, place.lat!]) : null;

  async function gpsCheckin() {
    if (!located) return;
    setMeasuring(true);
    try {
      const reading = await currentLocation();
      const m = distance(reading, { latitude: place.lat!, longitude: place.lng! });
      if (!canVisit(m, reading.accuracy, data.radius)) {
        const far = m >= 1000 ? (m / 1000).toFixed(1) + 'km' : Math.round(m) + 'm';
        game.toast(reading.accuracy != null && reading.accuracy > Math.min(100, data.radius)
          ? `위치 오차가 커요 (±${Math.round(reading.accuracy)}m). 밖에서 다시 시도하거나 수동 방문을 써 주세요.`
          : `아직 ${far} 떨어져 있어요. 체크인 범위는 ${data.radius}m예요.`);
        return;
      }
      const result = await act('visit', { saved_id: place.id, manual: false, memo: '' });
      if (result) arrivedHere('📍 GPS 체크인 성공!', result.delta);
    } catch (error) {
      const problem = (error as { problem?: GeoProblem }).problem;
      game.toast(problem ? gpsMessage(problem, null) : '현재 위치를 확인하지 못했어요. 수동 방문으로 기록해 보세요.');
    } finally { setMeasuring(false); }
  }
  function arrivedHere(text: string, delta?: number) {
    const pair = game.stage.frame().actors.map(a => a.id);
    if (!game.stage.busy) game.stage.place(pair, [place.lng!, place.lat!]);
    game.stage.perform(pair, 'jump', 800);
    setTimeout(() => game.stage.cheer(pair), 800);
    if (delta) game.stage.pop(game.me, `+${delta} XP`);
    game.celebrate({ title: delta ? '스탬프 획득!' : '가상 스탬프', lines: [cat.emoji + ' ' + title, text], xp: delta });
  }
  /** Simulated arrivals can be kept as a "virtual" visit that earns no XP and stays apart from real stamps. */
  async function visit(manual: boolean, virtual: boolean, text: string) {
    const result = await act('visit', { saved_id: place.id, manual, memo: '', simulated: virtual });
    if (result) arrivedHere(text, result.delta);
  }
  const canDelete = place.created_by === game.me || trip.owner_id === game.me;

  return <>
    {arrived && !simulated && <Card tone="butter"><P bold>🎉 도착했어요! 체크인하고 오늘의 이야기를 남겨요.</P></Card>}
    {arrived && simulated && !mineVisited && <Card tone="lilac">
      <P bold>🧭 이동 연출로 도착했어요</P>
      <P soft>실제로 와 있다면 방문으로, 미리 둘러본 것이라면 가상 방문으로 남겨요. 가상 방문은 경험치 없이 따로 표시돼요.</P>
      <Row>
        <Btn small tone="mint" label="✋ 실제로 왔어요" disabled={busy} onPress={() => visit(true, false, '✋ 실제 방문 기록')} />
        <Btn small tone="lilac" label="🧭 가상 방문으로" disabled={busy} onPress={() => visit(true, true, '🧭 가상 방문 (경험치 없음)')} />
      </Row>
    </Card>}
    <H>{cat.emoji} {title}</H>
    {placePhotos.length > 0 && <ScrollView horizontal contentContainerStyle={{ gap: 8 }}>
      {placePhotos.map(p => <PhotoView key={p.id} photo={p} thumb />)}
    </ScrollView>}
    <P soft>{cat.label}{place.label && place.name ? ' · ' + place.name : ''}{away != null ? ` · 내 캐릭터에서 ${away < 1000 ? Math.round(away) + 'm' : (away / 1000).toFixed(1) + 'km'}` : ''}</P>
    <P soft>{visits.length ? '🏅 ' + visits.map(v => member(data, v.user_id) + (v.simulated ? '(가상)' : v.manual ? '(수동)' : '(GPS)')).join(', ') + ' 방문' : '아직 아무도 방문하지 않았어요'}</P>
    {!located && <P soft>이전 버전에서 저장한 Google 장소라 지도 좌표가 없어요.</P>}
    <Row>
      {located && <Btn grow tone="sky" label="🧭 목적지로 이동" disabled={game.stage.busy}
        onPress={() => game.travelTo({ name: title, lat: place.lat!, lng: place.lng!, saved: place.id })} />}
      <Btn grow tone="mint" label="✍️ 경험 기록" onPress={() => game.open({ type: 'record', saved: place.id, kind: cat.record,
        simulated: arrived && simulated && !mineVisited })} />
    </Row>
    {!mineVisited && <Row>
      {located && <Btn grow small tone="plain" label={measuring ? '위치 확인 중…' : '📡 GPS 체크인'} disabled={busy || measuring}
        onPress={gpsCheckin} />}
      <Btn grow small tone="plain" label="✋ 수동 방문" disabled={busy} onPress={() =>
        confirm('수동으로 방문을 기록할까요?', '위치 확인 없이 스탬프를 찍어요.', () => void visit(true, false, '✋ 수동 방문 기록'))} />
    </Row>}

    <View style={{ gap: 8 }}>
      <Row><P bold>📜 이 장소의 퀘스트 {quests.length}</P>
        <Btn small tone="butter" label="+ 추가" onPress={() => game.open({ type: 'quest-edit', saved: place.id })} /></Row>
      {quests.map(q => <QuestCard key={q.id} quest={q} compact />)}
    </View>
    <View style={{ gap: 8 }}>
      <P bold>✍️ 남긴 기록 {records.length}</P>
      {records.map(r => <RecordCard key={r.id} record={r} />)}
    </View>

    <Row>
      <Btn small tone="plain" label={place.favorite ? '💛 관심 해제' : '🤍 관심 장소'} disabled={busy}
        onPress={() => act('place', { id: place.id, label: place.label ?? '', favorite: !place.favorite })} />
      <Btn small tone="plain" label="✏️ 이름·분류" onPress={() => setEditing(!editing)} />
      {canDelete && <Btn small tone="plain" label="🗑 장소 삭제" disabled={busy} onPress={() =>
        confirm('장소를 삭제할까요?', '방문·일정 기록이 있는 장소는 지울 수 없어요.', async () => {
          if (await act('spot_delete', { id: place.id })) game.open({ type: 'home' }, 'peek');
        })} />}
    </Row>
    {editing && <Card>
      <Input label="우리끼리 부르는 이름" value={label} maxLength={80} onChangeText={setLabel} />
      <Row>{(Object.keys(categories) as Category[]).map(c => (
        <Chip key={c} label={categories[c].emoji + ' ' + categories[c].label} active={category === c} onPress={() => setCategory(c)} />
      ))}</Row>
      <Btn tone="lilac" label="저장" disabled={busy} onPress={async () => {
        if (await act('place', { id: place.id, label, favorite: place.favorite, category })) setEditing(false);
      }} />
    </Card>}
  </>;
}
