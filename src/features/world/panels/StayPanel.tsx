// 묵을곳 (where we sleep): chosen right after a trip with nights is made, like the start of a game. Dates, times, booking
// and memo are shared live with the trip's members only (RLS + trip_stays). The quests a stay can start are added only
// if ticked. DayEnd wraps up a day when we come back in the evening; it never ends anything by itself.
import { useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import { Icon } from '@/components/Icon';
import { anchor } from '@/features/tutorial/anchors';
import { tripToday } from '@/features/trips/model';
import { emit } from '@/features/events/store';
import { confirmAction } from '@/lib/dialog';
import { color, radius, spacing, type } from '@/theme/tokens';
import { placeName } from '@/types/adventure';
import { CharacterSprite } from '../CharacterSprite';
import { avatarOf } from '../characters';
import { located } from '../dex';
import { useGame } from '../game';
import { measure, metres } from '../motion';
import { searchPlaces } from '../network';
import { savedMatch, type Picked } from '../places';
import { openNights, openRange } from '../guide';
import { isOpen as isAhead, stateOf } from '@/features/itinerary/order';
import { planItem } from '@/features/itinerary/api';
import { StopLine } from './StopPanels';
import { clearDrafts, useDraft } from '../drafts';
import { useSpot } from '../useSpot';
import { deleteStay, questProblem, saveStay, useDaySummary } from '../quest-api';
import { distanceLabel, duplicateOf } from '../quests';
import { dayPlan, nightsOf, stayFor, stayIdeas, staysWithPlaces, tripDays, type Stay } from '../stays';
import { Btn, Card, Chip, Clock, Failed, Footer, Input, Loading, P, Row, Section } from '../ui';

const time = (text: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(text.trim());

type Pick = Picked & { address?: string };

export function StayPanel({ saved, picked: spot, quests }: { saved?: string; picked?: Pick; /** Start at the quests of the 묵을곳 at this place. */ quests?: string }) {
  const game = useGame();
  const ready = game.ready;
  const [picked, setPicked] = useState<string | null>(saved ?? null);
  const [adding, setAdding] = useState(false);
  const [skipped, setSkipped] = useState(false);
  const [questsFor, setQuestsFor] = useState<Stay | null>(null);
  if (!ready) return <P soft>여행을 고르면 묵을곳을 정할 수 있어요.</P>;
  const { data, trip } = ready;
  const list = staysWithPlaces(game.stays, data.places);
  const nights = nightsOf(trip.start_date, trip.end_date);
  const open = openNights(trip.start_date, trip.end_date, game.stays);
  const asked = questsFor ?? (quests && !skipped ? list.find(s => s.place.id === quests)?.stay : undefined);
  if (asked) return <StayQuests key={asked.id} stay={asked} onDone={() => { setQuestsFor(null); setSkipped(true); }} />;
  // Not on the trip map yet: check its name, address and nights first. Nothing is saved until then.
  if (spot) return <StayForm key={spot.lat + ',' + spot.lng} picked={spot} stay={null} onDone={() => game.open({ type: 'stay' }, 'full')} />;
  const editing = picked ? list.find(s => s.place.id === picked)?.stay ?? null : null;
  if (picked && game.savedPlace(picked)) return <StayForm key={picked} saved={picked} stay={editing} onDone={() => setPicked(null)} />;
  const me = data.members.find(m => m.user_id === game.me);
  const look = avatarOf(me);
  return <>
    <View style={{ alignItems: 'center', gap: 6, backgroundColor: color.accentSoft, borderRadius: radius.xl, padding: spacing.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2 }}>
        <CharacterSprite who={look.model} look={look.look} action="idle" facing="front" scale={0.9} />
        {/* Luggage beside the character: an original drawing from the app's own line icons. */}
        <View accessibilityLabel="여행 가방" style={{ width: 34, height: 40, borderRadius: 8, backgroundColor: '#D9694A', borderWidth: 2,
          borderColor: '#7A5A3A', alignItems: 'center', justifyContent: 'center', marginBottom: 6 }}>
          <Icon name="bag" size={18} color="#FFFFFF" active />
        </View>
      </View>
      <Text accessibilityRole="header" style={{ color: color.text, ...type.display, textAlign: 'center' }}>
        {list.length ? '우리의 묵을곳' : '이번 여행은 어디에서 묵을까요?'}</Text>
      <Text style={{ color: color.muted, ...type.label, textAlign: 'center' }}>
        {list.length ? '여행을 마치고 돌아올 곳이에요.' : `우리의 묵을곳을 정해봐요! ${nights ? `${nights}박 동안 ` : ''}여행을 마치고 돌아올 곳이에요.`}</Text>
    </View>
    {list.map(({ stay, place }) => <StayCard key={stay.id} stay={stay} name={place.label || place.name || '묵을곳'}
      point={located(place) ? [place.lng, place.lat] : null} onEdit={() => setPicked(place.id)} onQuests={() => setQuestsFor(stay)} />)}
    {list.length > 0 && open.length > 0 && <Card tone="butter"><P bold>묵을곳이 없는 밤이 {open.length}박 있어요</P>
      <P soft>{open.map(d => d.slice(5).replace('-', '/')).join(', ')} 밤에 묵을 곳을 더 정할 수 있어요.</P></Card>}
    {(adding || !list.length || open.length > 0) && <StayPicker onPick={setPicked} />}
    {list.length > 0 && !adding && !open.length && nights > 1 && <Btn tone="plain" icon="plus" label="다른 날짜의 묵을곳 추가" onPress={() => setAdding(true)} />}
    {list.length > 0 && <DayPlan stays={game.stays} name={s => { const p = list.find(x => x.stay.id === s?.id)?.place; return p ? p.label || p.name || '묵을곳' : '묵을곳'; }} />}
    {!list.length && <Btn tone="plain" label="나중에 정하기" onPress={() => game.open({ type: 'home' }, 'peek')} />}
    <P soft>묵을곳의 정확한 위치와 예약 정보는 이 여행의 메이트에게만 보여요. 친구에게는 보이지 않아요.</P>
  </>;
}

function StayCard({ stay, name, point, onEdit, onQuests }: { stay: Stay; name: string; point: [number, number] | null; onEdit: () => void;
  onQuests: () => void }) {
  const game = useGame();
  const me = game.stage.here();
  const away = me && point ? metres(me, point) : null;
  return <Card>
    <Row style={{ flexWrap: 'nowrap' }}>
      <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: '#D9694A', alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="bed" size={20} color="#FFFFFF" active />
      </View>
      <View style={{ flex: 1 }}>
        <P bold>{name}</P>
        <Text style={{ color: color.muted, ...type.caption }}>
          {stay.check_in ? `${stay.check_in.slice(5).replace('-', '/')} ${stay.check_in_time ?? ''} 체크인 → ${stay.check_out?.slice(5).replace('-', '/')} ${stay.check_out_time ?? ''} 체크아웃`
            : '날짜 미정 · 여행 내내'}{away != null ? ` · 여기서 ${distanceLabel(away)}` : ''}</Text>
      </View>
    </Row>
    {!!stay.booking && <P soft>예약: {stay.booking}</P>}
    {!!stay.memo && <P soft>{stay.memo}</P>}
    <Row>
      {point && <Btn small tone="mint" icon="navigate" label="묵을곳으로 돌아가기"
        onPress={() => void game.headTo({ name, lat: point[1], lng: point[0], saved: stay.saved_id })} />}
      {point && <Btn small tone="plain" icon="search" label="주변 탐험" onPress={() => { game.focus(point, 16); game.open({ type: 'home' }, 'peek');
        game.toast('묵을곳 주변이에요. 가게나 장소를 눌러 퀘스트를 만들어 보세요'); }} />}
      <Btn small tone="plain" icon="edit" label="고치기" onPress={onEdit} />
      <Btn small tone="plain" icon="flag" label="묵을곳 퀘스트" onPress={onQuests} />
    </Row>
  </Card>;
}

/** Search for the stay, or pick a place already on the trip map. Searching uses the same free search as the map. */
function StayPicker({ onPick }: { onPick: (saved: string) => void }) {
  const game = useGame();
  const { data, trip } = game.ready!;
  const [text, setText] = useDraft('stay-search:' + trip.id, '');
  const [results, setResults] = useState<(Picked & { address?: string })[]>([]);
  const [busy, setBusy] = useState(false);
  const candidates = data.places.filter(p => p.category === 'stay');
  const others = data.places.filter(p => p.category !== 'stay').slice(-6);
  const find = async () => {
    if (!text.trim()) return;
    setBusy(true);
    try { setResults((await searchPlaces(text.trim(), game.center, trip.country)).slice(0, 6)); }
    catch { game.toast('검색하지 못했어요. 연결을 확인해 주세요'); } finally { setBusy(false); }
  };
  const choose = (picked: Pick) => {
    const known = savedMatch(data.places, picked);
    game.focus([picked.lng, picked.lat], 17, true);
    game.open(known ? { type: 'stay', saved: known.id } : { type: 'stay', picked }, 'half');
  };
  return <Section title="묵을곳 고르기">
    <Row style={{ flexWrap: 'nowrap', alignItems: 'flex-end' }}>
      <View style={{ flex: 1 }}><Input label="호텔·묵을곳 이름으로 검색" value={text} onChangeText={setText} placeholder="예: 난바 호텔"
        returnKeyType="search" onSubmitEditing={() => void find()} /></View>
      <View style={{ paddingBottom: 4 }}><Btn small icon="search" label="찾기" disabled={busy || !text.trim()} onPress={() => void find()} /></View>
    </Row>
    {results.map(r => <Pressable key={r.lat + ',' + r.lng} accessibilityRole="button" accessibilityLabel={`묵을곳으로: ${r.name}`} disabled={busy}
      onPress={() => choose(r)} style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12,
        borderRadius: radius.md, borderWidth: 1, borderColor: color.line, backgroundColor: color.surface }}>
      <Icon name="bed" size={18} color={color.primaryInk} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: color.text, ...type.label, fontWeight: '700' }}>{r.name}</Text>
        {!!r.address && <Text numberOfLines={1} style={{ color: color.muted, ...type.caption }}>{r.address}</Text>}
      </View>
    </Pressable>)}
    {(candidates.length > 0 || others.length > 0) && <Row>
      {[...candidates, ...others].map(p => <Chip key={p.id} icon={p.category === 'stay' ? 'bed' : undefined} label={placeName(data, p.id)}
        onPress={() => onPick(p.id)} />)}
    </Row>}
    <Btn small tone="plain" icon="map" label="지도에서 선택하기" onPress={() => game.startPick('stay')} />
  </Section>;
}

function StayForm({ saved, picked, stay, onDone }: { saved?: string; picked?: Pick; stay: Stay | null; onDone: () => void }) {
  const game = useGame();
  const client = useQueryClient();
  const { trip } = game.ready!;
  const days = tripDays(trip.start_date, trip.end_date);
  // What was typed stays if the sheet is closed and the same place is opened again.
  const draft = `stay:${trip.id}:${saved ?? `${picked?.lat},${picked?.lng}`}:`;
  // A second 묵을곳 is most likely for the nights that have none yet.
  const today = tripToday(trip);
  const range = openRange(today > trip.start_date ? today : trip.start_date, trip.end_date, game.stays);
  const [checkIn, setCheckIn] = useDraft(draft + 'in', stay?.check_in ?? range?.from ?? '');
  const [checkOut, setCheckOut] = useDraft(draft + 'out', stay?.check_out ?? range?.to ?? '');
  const [inTime, setInTime] = useDraft(draft + 'inTime', stay?.check_in_time ?? '15:00');
  const [outTime, setOutTime] = useDraft(draft + 'outTime', stay?.check_out_time ?? '11:00');
  const [booking, setBooking] = useDraft(draft + 'booking', stay?.booking ?? '');
  const [memo, setMemo] = useDraft(draft + 'memo', stay?.memo ?? '');
  const [typed, setTyped] = useDraft<string | null>(draft + 'name', null);
  const [more, setMore] = useState(!!(stay?.booking || stay?.memo));
  const [busy, setBusy] = useState(false);
  const place = game.savedPlace(saved);
  const point: Pick = picked ?? { name: place?.label || place?.name || '묵을곳', category: 'stay', lat: place?.lat ?? 0, lng: place?.lng ?? 0, osm_ref: null };
  const spot = useSpot(picked || place?.lat != null ? point : undefined, true);
  const name = typed ?? spot.name;
  const datesOk = !checkIn || !checkOut || checkOut > checkIn;
  const timesOk = (!inTime || time(inTime)) && (!outTime || time(outTime));
  const save = async () => {
    setBusy(true);
    try {
      const id = saved ?? await game.saveSpot({ ...picked!, name: name.trim().slice(0, 80), category: 'stay' });
      if (!id) return;
      await saveStay(client, trip.id, { saved_id: id, check_in: checkIn || null, check_out: checkIn ? checkOut || null : null,
        check_in_time: inTime || null, check_out_time: outTime || null, booking: booking.trim() || null, memo: memo.trim() || null,
        revision: stay?.revision });
      clearDrafts(draft);
      game.stage.perform(game.stage.frame().actors.map(a => a.id), 'celebrate', 1600);
      if (stay) { game.toast('묵을곳을 고쳤어요'); onDone(); return; }
      // Back to the map, where the next step waits; the 묵을곳's own quests are offered, never put in the way.
      game.stayAdded([point.lng, point.lat]);
      game.toast('묵을곳을 정했어요! 지도에 표시했어요', game.teaching ? undefined : { label: '체크인 퀘스트', run: () => game.open({ type: 'stay', quests: id }, 'full') });
    } catch (error) {
      game.stumbled();
      game.toast(questProblem(error));
    } finally { setBusy(false); }
  };
  return <>
    {picked && !picked.name ? <Input label="묵을곳 이름" value={name} maxLength={80} onChangeText={setTyped}
      placeholder={spot.loading ? '이름을 찾는 중…' : '예: 우리 호텔'} />
      : <Text accessibilityRole="header" style={{ color: color.text, ...type.display }}>{name}</Text>}
    <View style={{ flexDirection: 'row', gap: 6, marginTop: -8 }}>
      <Icon name="pin" size={15} color={color.muted} />
      <Text accessibilityLabel={`주소 ${spot.address || '없음'}`} style={{ flex: 1, color: color.muted, ...type.label }}>
        {spot.address || (spot.loading ? '주소를 찾는 중…' : '주소 정보가 없어요. 지도의 표시 위치를 확인해 주세요.')}</Text>
    </View>
    {days.length > 1 && <Section title="체크인 · 체크아웃 날짜">
      <Row>{days.slice(0, -1).map((d, i) => <Chip key={d} label={`체크인 Day ${i + 1}`} active={checkIn === d} disabled={d < today && checkIn !== d}
        onPress={() => { setCheckIn(d); if (checkOut <= d) setCheckOut(days[i + 1]!); }} />)}</Row>
      <Row>{days.slice(1).map((d, i) => <Chip key={d} label={`체크아웃 Day ${i + 2}`} active={checkOut === d} disabled={d < today && checkOut !== d}
        onPress={() => setCheckOut(d)} />)}</Row>
      {!datesOk && <P soft>체크아웃은 체크인 다음 날 이후여야 해요.</P>}
    </Section>}
    <Footer>
      <View ref={anchor('sheet:stay-save')} collapsable={false} style={{ flexGrow: 1, flexDirection: 'row' }}>
        <Btn grow label="이곳을 묵을곳으로" icon="check" disabled={busy || !datesOk || !timesOk || !name.trim()} onPress={() => void save()} /></View>
      <Btn tone="plain" label="취소" onPress={picked ? game.back : onDone} />
    </Footer>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: more }} onPress={() => setMore(!more)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 }}>
      <Icon name={more ? 'up' : 'down'} size={16} color={color.muted} />
      <Text style={{ color: color.muted, ...type.label }}>시간 · 예약 정보 · 메모 (선택)</Text>
    </Pressable>
    {more && <><Row style={{ flexWrap: 'nowrap' }}>
      <View style={{ flex: 1 }}><Clock label="체크인 시간" value={inTime} onChange={setInTime} optional /></View>
      <View style={{ flex: 1 }}><Clock label="체크아웃 시간" value={outTime} onChange={setOutTime} optional /></View>
    </Row>
    <Input label="예약 정보 (선택)" value={booking} onChangeText={setBooking} maxLength={300} placeholder="예: 예약번호 끝 4자리, 예약한 사이트" />
    <Input label="메모 (선택)" value={memo} onChangeText={setMemo} maxLength={1000} multiline placeholder="예: 1층 편의점, 짐 보관 가능" />
    <P soft>예약번호 전체나 결제 정보는 적지 않는 것을 권해요. 이 여행의 메이트에게만 보여요.</P></>}
    {stay && <Btn small tone="plain" icon="trash" label="묵을곳에서 빼기" disabled={busy} onPress={() => confirmAction('묵을곳에서 뺄까요?',
      '장소는 지도에 남고, 날짜·예약 정보만 지워져요.', () => void deleteStay(client, trip.id, stay.id).then(onDone).catch(e => game.toast(questProblem(e))))} />}
  </>;
}

/** The quests a stay can start: nothing is added unless ticked (체크인하기 is ticked to begin with). */
function StayQuests({ stay, onDone }: { stay: Stay; onDone: () => void }) {
  const game = useGame();
  const { data, trip, act } = game.ready!;
  const days = tripDays(trip.start_date, trip.end_date);
  const ideas = useMemo(() => stayIdeas(tripDays(trip.start_date, trip.end_date), stay), [trip.start_date, trip.end_date, stay]);
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(['checkin']));
  const [busy, setBusy] = useState(false);
  const add = async () => {
    setBusy(true);
    let made = 0;
    try {
      for (const idea of ideas.filter(i => chosen.has(i.key))) {
        const saved = idea.atStay ? stay.saved_id : null;
        if (duplicateOf(data.quests, idea.name, saved)) continue;
        const result = await act('quest_create', { name: idea.name, description: '', kind: 'SUB', priority: 3, reward: 100, saved_id: saved,
          day: idea.day, category: idea.kind, proof: idea.proof });
        if (result) made++;
      }
      game.toast(made ? `묵을곳 퀘스트 ${made}개를 추가했어요` : '추가한 퀘스트가 없어요');
      onDone();
    } finally { setBusy(false); }
  };
  return <>
    <Card tone="mint"><P bold>묵을곳이 지도에 생겼어요!</P><P soft>함께 할 퀘스트를 골라요. 고른 것만 추가돼요.</P></Card>
    {ideas.map(idea => {
      const on = chosen.has(idea.key);
      return <Pressable key={idea.key} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={idea.name}
        onPress={() => setChosen(prev => { const next = new Set(prev); if (on) next.delete(idea.key); else next.add(idea.key); return next; })}
        style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, borderRadius: radius.md,
          borderWidth: on ? 2 : 1, borderColor: on ? color.primary : color.line, backgroundColor: on ? color.primarySoft : color.surface }}>
        <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: on ? color.primary : color.faint,
          backgroundColor: on ? color.primary : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
          {on && <Icon name="check" size={14} color="#FFFFFF" active />}
        </View>
        <Text style={{ flex: 1, color: color.text, ...type.label, fontWeight: '700' }}>{idea.name}</Text>
        {idea.day && <Text style={{ color: color.muted, ...type.caption }}>Day {days.indexOf(idea.day) + 1}</Text>}
      </Pressable>;
    })}
    <Footer>
      <Btn grow label={`선택한 ${chosen.size}개 추가`} icon="plus" disabled={busy || !chosen.size} onPress={() => void add()} />
      <Btn tone="plain" label="건너뛰기" onPress={onDone} />
    </Footer>
  </>;
}

/** A suggested shape for every day; the airport legs can be switched off. Only a suggestion: nothing is saved. */
function DayPlan({ stays, name }: { stays: Stay[]; name: (stay: Stay | undefined) => string }) {
  const game = useGame();
  const { trip } = game.ready!;
  const [airport, setAirport] = useState({ arrive: true, depart: true });
  const days = tripDays(trip.start_date, trip.end_date);
  const plan = dayPlan(days, stays, name, airport);
  return <Section title="하루 일정 제안">
    <Row>
      <Chip label="첫날 공항 도착" active={airport.arrive} onPress={() => setAirport(a => ({ ...a, arrive: !a.arrive }))} />
      <Chip label="마지막 날 공항" active={airport.depart} onPress={() => setAirport(a => ({ ...a, depart: !a.depart }))} />
    </Row>
    {plan.map(d => <View key={d.day} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
      <Text style={{ width: 52, color: color.primaryInk, fontWeight: '800', fontSize: 13 }}>DAY {d.index}</Text>
      <Text style={{ flex: 1, color: color.text, ...type.label }}>{d.steps.map(s => s.label).join(' → ')}</Text>
    </View>)}
    <P soft>제안일 뿐이에요. 일정 탭에서 자유롭게 바꿀 수 있어요.</P>
  </Section>;
}

/** "오늘의 모험을 마칠까요?": what today held, tomorrow's plan, and one line to remember it by. */
export function DayEnd({ day }: { day?: string }) {
  const game = useGame();
  const ready = game.ready, client = useQueryClient();
  const today = day ?? (ready ? tripToday(ready.trip) : '');
  const summary = useDaySummary(ready?.trip.id, today, !!ready);
  const [line, setLine] = useState('');
  const [busy, setBusy] = useState(false);
  if (!ready) return null;
  const { data, trip, act } = ready;
  const days = tripDays(trip.start_date, trip.end_date);
  const tomorrow = days[days.indexOf(today) + 1];
  const next = tomorrow ? data.quests.filter(q => q.due === tomorrow && q.status !== 'COMPLETED') : [];
  const walked = (() => { const trail = game.stage.frame().trail; return trail && trail.length > 1 ? measure(trail).at(-1) ?? 0 : 0; })();
  const stay = stayFor(game.stays, today);
  const s = summary.data, { journey } = game, mine = journey.on && today === journey.today ? journey.items : [], cleared = mine.filter(i => stateOf(i) === 'done'), skipped = mine.filter(i => stateOf(i) === 'skipped'), left = mine.filter(isAhead);
  const rest = async () => {
    setBusy(true);
    try {
      if (line.trim()) await act('record', { kind: 'other', together: data.members.length > 1, title: null, body: line.trim(), rating: null,
        amount: null, currency: null, visited_at: new Date().toISOString(), saved_id: stay?.saved_id ?? null, quest_id: null, manual: true, simulated: false });
      if (journey.on && today === journey.today) await journey.mark('ended');
      game.stage.perform(game.stage.frame().actors.map(a => a.id), 'sleep', 4000);
      emit({ key: 'day-end:' + today, kind: 'day_end', at: Date.now(), scope: 'me', again: 60_000, title: '오늘의 모험 끝!', who: data.members.map(m => m.user_id),
        lines: [s ? `다녀온 곳 ${s.places.length} · 완료한 퀘스트 ${s.quests.length}` : `Day ${days.indexOf(today) + 1}`, tomorrow ? '푹 쉬고 내일 또 떠나요' : '마지막 밤이에요. 푹 쉬어요'] });
      game.open({ type: 'home' }, 'peek');
    } finally { setBusy(false); }
  };
  const facts: [string, string, string][] = s ? [
    ['pin', '방문한 곳', `${s.places.length}곳`], ['check', '완료한 퀘스트', `${s.quests.length}개`], ['star', '얻은 점수', `${s.xp}점`],
    ['camera', '함께 찍은 사진', `${s.photo_count}장`], ['ticket', '쓴 돈', s.spent_krw ? `₩${s.spent_krw.toLocaleString()}` : '—'],
    ['route', '걸은 거리', walked ? distanceLabel(walked) : '—'],
  ] : [];
  return <>
    <View style={{ alignItems: 'center', gap: 6, backgroundColor: '#2E3A5C', borderRadius: radius.xl, padding: spacing.lg }}>
      <Icon name="moon" size={28} color="#FFD978" active />
      <Text accessibilityRole="header" style={{ color: '#FFFFFF', ...type.display, textAlign: 'center' }}>오늘의 모험을 마칠까요?</Text>
      <Text style={{ color: '#C9D3EA', ...type.label }}>{today.slice(5).replace('-', '/')} · Day {days.indexOf(today) + 1}</Text>
    </View>
    {summary.isLoading && <Loading rows={2} />}
    {summary.isError && <Failed title="오늘의 기록을 불러오지 못했어요" hint={questProblem(summary.error)} busy={summary.isFetching} onRetry={() => void summary.refetch()} />}
    {s && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
      {facts.map(([icon, label, value]) => <View key={label} style={{ width: '31%', flexGrow: 1, backgroundColor: color.surface, borderRadius: radius.md,
        padding: 10, gap: 2, alignItems: 'center' }}>
        <Icon name={icon} size={18} color={color.primaryInk} />
        <Text style={{ color: color.text, fontSize: 16, fontWeight: '800' }}>{value}</Text>
        <Text style={{ color: color.muted, ...type.caption }}>{label}</Text>
      </View>)}
    </View>}
    {s && s.places.length > 0 && <P soft>오늘 간 곳: {s.places.map(p => p.name).join(', ')}</P>}
    {s && s.quests.length > 0 && <P soft>완료한 퀘스트: {s.quests.join(', ')}</P>}
    {mine.length > 0 && <Section title={`오늘의 일정 · 방문 완료 ${cleared.length}/${mine.length}`}>
      <View>{[...cleared, ...skipped].map(i => <StopLine key={i.id} item={i} onPress={() => game.open({ type: 'stop', id: i.id }, 'half')} />)}</View>
      {cleared.length > 0 && <Btn small tone="mint" icon="map" label="오늘 다녀온 지도 보기" onPress={() => { journey.view(today, 'all'); game.open({ type: 'home' }, 'peek'); }} />}
    </Section>}
    {left.length > 0 && <Section title={`아직 가지 않은 곳 ${left.length}`}>
      <P soft>그대로 두어도 괜찮아요. 자동으로 옮기지 않아요.</P>
      {left.map(i => <View key={i.id} style={{ gap: 4, backgroundColor: color.surface, borderRadius: radius.md, padding: spacing.md }}>
        <P bold>{placeName(data, i.saved_id)}</P>
        <Row>
          {tomorrow && !i.fixed && <Btn small tone="mint" label="내일로 옮기기" disabled={busy || ready.busy} onPress={() => void planItem(client, trip.id, i, { day: tomorrow })} />}
          <Btn small tone="plain" icon="skip" label="건너뛰기" disabled={busy || ready.busy} onPress={() => void journey.skip(i)} />
        </Row></View>)}
      {data.members.length > 1 && !!tomorrow && <P soft>함께 가는 일정을 옮기면 메이트의 일정도 함께 바뀌어요. 건너뛰기는 나에게만 적용돼요.</P>}
    </Section>}
    <Section title="내일의 계획">
      {next.length ? next.slice(0, 4).map(q => <P key={q.id}>· {q.name}</P>) : <P soft>{tomorrow ? '아직 정한 퀘스트가 없어요.' : '내일은 여행이 끝나요. 체크아웃을 잊지 마세요!'}</P>}
    </Section>
    <Input label="오늘의 한 줄 후기 (선택)" value={line} onChangeText={setLine} maxLength={300} placeholder="예: 라멘 줄 기다린 보람이 있었다" />
    <Row>
      <Btn grow label="오늘의 여행 마무리" icon="moon" disabled={busy} onPress={() => void rest()} />
      <Btn tone="plain" label="계속 여행하기" onPress={() => { if (journey.marks.ended) void journey.mark('resumed'); game.open({ type: 'home' }, 'peek'); }} />
    </Row>
  </>;
}
