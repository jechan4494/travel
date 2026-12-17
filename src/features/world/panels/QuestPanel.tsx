import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';
import { validDate } from '@/features/trips/model';
import { confirmAction } from '@/lib/dialog';
import { discard, pending } from '@/services/offline';
import { placeName, type Quest } from '@/types/adventure';
import { useGame } from '../game';
import { categories } from '../places';
import { Btn, Card, Chip, Input, P, Row } from '../ui';

const kinds = { MAIN: '⭐ 메인', SUB: '🌱 서브', HIDDEN: '🎁 히든' } as const;
const ideas: Record<string, string[]> = {
  food: ['라멘 먹기', '현지 디저트 맛보기', '메뉴판에서 모르는 음식 시켜보기'],
  cafe: ['마음에 드는 카페 발견하기', '창가 자리에서 커피 한 잔'],
  sight: ['함께 사진 찍기', '전망 좋은 곳 찾기', '기념 스탬프 찍기'],
  shop: ['시계 구경하기', '기념품 하나씩 고르기', '서로 선물 사주기'],
  other: ['둘이 셀카 찍기', '길거리 공연 보기', '새로운 골목 걷기'],
};

export function QuestPanel() {
  const game = useGame();
  const ready = game.ready;
  const client = useQueryClient();
  const [filter, setFilter] = useState<'open' | 'done' | 'all'>('open');
  if (!ready) return <P soft>여행을 선택하면 퀘스트를 만들 수 있어요.</P>;
  const { data } = ready;
  const { queue, key } = game.state;
  const list = data.quests.filter(q => filter === 'all' ? true : filter === 'done'
    ? q.status === 'COMPLETED' : q.status !== 'COMPLETED' && q.status !== 'SKIPPED');
  return <>
    <Btn label="+ 새 퀘스트" tone="butter" onPress={() => game.open({ type: 'quest-edit' })} />
    <Row>
      <Chip label="진행 중" active={filter === 'open'} onPress={() => setFilter('open')} />
      <Chip label="완료" active={filter === 'done'} onPress={() => setFilter('done')} />
      <Chip label="전체" active={filter === 'all'} onPress={() => setFilter('all')} />
    </Row>
    {queue.map(command => <Card key={command.request_id} tone="pink">
      <P>📶 완료 대기 · {data.quests.find(q => q.id === command.payload.id)?.name ?? '삭제된 퀘스트'}</P>
      <P soft>연결되면 다시 보내요. 파트너가 먼저 바꿨다면 대기를 취소하세요.</P>
      <Btn small tone="plain" label="대기 취소" onPress={() => {
        discard(key, command.request_id);
        client.setQueryData(['queue', key], pending(key));
      }} />
    </Card>)}
    {!list.length && <P soft>{filter === 'done' ? '아직 완료한 퀘스트가 없어요.' : '하고 싶은 일을 자유롭게 퀘스트로 만들어 보세요. 순서도 날짜도 정하지 않아도 돼요.'}</P>}
    {list.map(q => <QuestCard key={q.id} quest={q} />)}
  </>;
}

export function QuestCard({ quest: q, compact }: { quest: Quest; compact?: boolean }) {
  const game = useGame();
  const { data, busy, act, queue } = game.ready!;
  const done = q.status === 'COMPLETED';
  const waiting = queue.some(c => c.payload.id === q.id);
  const place = game.savedPlace(q.saved_id);
  const remove = () => confirmAction('퀘스트를 삭제할까요?', q.name,
    () => void act('quest_delete', { id: q.id, revision: q.revision }), '삭제');
  return <Card tone={done ? 'mint' : 'plain'}>
    <P bold>{done ? '✅ ' : ''}{q.name}</P>
    <P soft>{q.status === 'IN_PROGRESS' ? '⭐ 진행 중 · ' : ''}{kinds[q.kind]} · {q.reward} XP{!compact && q.saved_id ? ' · 📍 ' + placeName(data, q.saved_id) : ''}</P>
    {(!!q.menu || !!q.activity || q.budget != null || !!q.due) && <P soft>
      {[q.menu && '🍜 ' + q.menu, q.activity && '🎯 ' + q.activity,
        q.budget != null && '💰 ' + Number(q.budget).toLocaleString('ko-KR') + ' ' + q.budget_currency, q.due && '📅 ' + q.due]
        .filter(Boolean).join('  ·  ')}</P>}
    {!!q.description && <P soft>📝 {q.description}</P>}
    <Row>
      {done ? <Btn small tone="plain" label="완료 취소" disabled={busy}
        onPress={() => act('quest_status', { id: q.id, revision: q.revision, status: 'NOT_STARTED' })} />
        : <Btn small tone="mint" label={waiting ? '동기화 대기' : '✅ 완료!'} disabled={busy || waiting} onPress={() => game.complete(q)} />}
      {!done && !waiting && <Btn small tone="sky" label={q.status === 'IN_PROGRESS' ? '🧭 이동' : '⭐ 시작'} disabled={busy || game.stage.busy}
        onPress={() => game.begin(q)} />}
      {!done && !waiting && <>
        <Btn small tone="plain" label="✏️" onPress={() => game.open({ type: 'quest-edit', quest: q })} />
        <Btn small tone="plain" label="🗑" disabled={busy} onPress={remove} />
      </>}
      {done && <Btn small tone="plain" label="✍️ 기록" onPress={() => game.open({ type: 'record', saved: q.saved_id, quest: q,
        kind: place ? categories[place.category].record : 'other' })} />}
    </Row>
  </Card>;
}

export function QuestEditor({ quest, saved }: { quest?: Quest; saved?: string | null }) {
  const game = useGame();
  const ready = game.ready;
  const [name, setName] = useState(quest?.name ?? '');
  const [description, setDescription] = useState(quest?.description ?? '');
  const [kind, setKind] = useState<Quest['kind']>(quest?.kind ?? 'SUB');
  const [reward, setReward] = useState(quest?.reward ?? 100);
  const [place, setPlace] = useState<string | null>(quest?.saved_id ?? saved ?? null);
  const [menu, setMenu] = useState(quest?.menu ?? '');
  const [activity, setActivity] = useState(quest?.activity ?? '');
  const [budget, setBudget] = useState(quest?.budget != null ? String(quest.budget) : '');
  const [currency, setCurrency] = useState(quest?.budget_currency ?? 'KRW');
  const [day, setDay] = useState(quest?.due ?? '');
  if (!ready) return <P soft>여행을 선택하면 퀘스트를 만들 수 있어요.</P>;
  const { data, busy, act } = ready;
  const target = game.savedPlace(place);
  const suggestions = ideas[target?.category ?? 'other'] ?? [];
  const dayOk = !day || (validDate(day) && day >= ready.trip.start_date && day <= ready.trip.end_date);
  const budgetOk = !budget.trim() || (/^\d+(\.\d{1,3})?$/.test(budget.trim()) && +budget > 0 && /^[A-Z]{3}$/.test(currency));
  const valid = name.trim().length > 0 && name.trim().length <= 80 && dayOk && budgetOk;
  async function save() {
    const result = await act(quest ? 'quest_edit' : 'quest_create', {
      id: quest?.id, revision: quest?.revision, name, description, kind, priority: kind === 'MAIN' ? 5 : 3,
      reward, saved_id: place, day: day || null, menu: menu.trim() || null, activity: activity.trim() || null,
      budget: budget.trim() || null, budget_currency: budget.trim() ? currency : null,
    });
    if (!result) return;
    game.toast(quest ? '퀘스트를 고쳤어요' : '✨ 새 퀘스트가 생겼어요!');
    game.open(place ? { type: 'place', saved: place } : { type: 'quests' });
  }
  return <>
    <Input label="무엇을 해 볼까요?" value={name} maxLength={80} placeholder="예: 도톤보리에서 라멘 먹기" onChangeText={setName} />
    <Row>{suggestions.map(s => <Chip key={s} label={s} tone="butter" onPress={() => setName(s)} />)}</Row>
    <Input label="🍜 먹고 싶은 메뉴 (선택)" value={menu} maxLength={80} placeholder="예: 돈코츠 라멘" onChangeText={setMenu} />
    <Input label="🎯 하고 싶은 활동 (선택)" value={activity} maxLength={120} placeholder="예: 글리코 간판 앞에서 같이 사진" onChangeText={setActivity} />
    <Row style={{ flexWrap: 'nowrap' }}>
      <View style={{ flex: 2 }}><Input label="💰 예상 비용 (선택)" value={budget} keyboardType="decimal-pad" placeholder="0" onChangeText={setBudget} /></View>
      <View style={{ flex: 1 }}><Input label="통화" value={currency} maxLength={3} autoCapitalize="characters"
        onChangeText={v => setCurrency(v.toUpperCase())} /></View>
    </Row>
    <Input label={`📅 방문 예정일 (선택 · ${ready.trip.start_date} ~ ${ready.trip.end_date})`} value={day} placeholder="YYYY-MM-DD" onChangeText={setDay} />
    {!dayOk && <P soft>여행 기간 안의 날짜를 YYYY-MM-DD로 입력하세요. 비워 두면 언제든 괜찮아요.</P>}
    {!budgetOk && <P soft>비용은 숫자로, 통화는 JPY처럼 영문 3자로 입력하세요.</P>}
    <Input label="📝 메모 (선택)" value={description} maxLength={2000} multiline onChangeText={setDescription} />
    <P soft>종류</P>
    <Row>{(Object.keys(kinds) as Quest['kind'][]).map(k =>
      <Chip key={k} label={kinds[k]} active={kind === k} onPress={() => setKind(k)} />)}</Row>
    <P soft>보상</P>
    <Row>{[50, 100, 200, 300].map(n => <Chip key={n} tone="butter" label={n + ' XP'} active={reward === n} onPress={() => setReward(n)} />)}</Row>
    <P soft>장소 (선택 · 같은 장소에 퀘스트를 여러 개 만들 수 있어요)</P>
    <Row>
      <Chip label="장소 없음" active={!place} onPress={() => setPlace(null)} />
      {data.places.map(p => <Chip key={p.id} label={categories[p.category].emoji + ' ' + placeName(data, p.id)}
        active={place === p.id} onPress={() => setPlace(p.id)} />)}
    </Row>
    <Row>
      <Btn grow label={quest ? '저장' : '퀘스트 만들기'} disabled={busy || !valid} onPress={save} />
      <Btn tone="plain" label="취소" onPress={() => game.open(place ? { type: 'place', saved: place } : { type: 'quests' })} />
    </Row>
  </>;
}
