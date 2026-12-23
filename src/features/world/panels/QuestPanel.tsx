import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Icon } from '@/components/Icon';
import { validDate } from '@/features/trips/model';
import { confirmAction } from '@/lib/dialog';
import { discard, pending } from '@/services/offline';
import { color, radius, spacing, type } from '@/theme/tokens';
import { member, placeName, type Audience, type Proof, type Quest, type QuestType } from '@/types/adventure';
import { useGame } from '../game';
import { categories } from '../places';
import { crewOf, duplicateOf, isOpen, needOf, phaseOf, phases, progressOf, proofLabel, proofs, questTypeOrder, questTypes, swapped, typeOf, type Phase } from '../quests';
import { Btn, Card, Chip, Input, Meter, P, Row, Section, Segments } from '../ui';
import { QuestLine } from './HomePanel';

type Filter = 'open' | 'done' | 'held' | 'all';
const ideas: Record<QuestType, string[]> = {
  visit: ['전망대 올라가기', '현지 시장 구경하기', '기념 스탬프 찍기'],
  food: ['현지 라멘 먹고 별점 남기기', '디저트 하나씩 나눠 먹기', '메뉴판에서 모르는 음식 시켜보기'],
  photo: ['간판 앞에서 단체 사진 찍기', '야경 배경으로 사진 찍기', '서로 몰래 찍어주기'],
  shop: ['서로 기념품 골라주기', '편의점 간식 털기', '맞춤 아이템 하나 사기'],
  experience: ['야경 보면서 산책하기', '유카타 입어보기', '오락실에서 인형 뽑기'],
  free: ['강가 벤치에서 쉬어가기', '새로운 골목 걷기', '길거리 공연 보기'],
};

export function QuestPanel() {
  const game = useGame();
  const ready = game.ready;
  const client = useQueryClient();
  const [filter, setFilter] = useState<Filter>('open');
  if (!ready) return <P soft>여행을 선택하면 퀘스트를 만들 수 있어요.</P>;
  const { data } = ready;
  const { queue, key } = game.state;
  const phaseIn = (q: Quest) => phaseOf(q, data.visits);
  const list = data.quests.filter(q => {
    const p = phaseIn(q);
    return filter === 'all' || (filter === 'open' ? isOpen(p) : filter === 'done' ? p === 'done' : p === 'held');
  });
  const progress = progressOf(data.quests);
  const ordering = (data.schema ?? 0) >= 3 && filter === 'open';
  return <>
    <View style={{ gap: 6 }}>
      <Row style={{ flexWrap: 'nowrap' }}>
        <Meter value={progress.fraction} color={color.secondary} />
        <Text style={{ color: color.muted, ...type.label }}>{progress.done}/{progress.total} 완료</Text>
      </Row>
    </View>
    <Segments value={filter} onChange={setFilter} options={[
      { id: 'open', label: '진행' }, { id: 'done', label: '완료' }, { id: 'held', label: '보류' }, { id: 'all', label: '전체' }]} />
    {queue.map(command => <Card key={command.request_id} tone="butter">
      <P>연결 대기 · {data.quests.find(q => q.id === command.payload.id)?.name ?? (command.operation === 'record' ? '여행 기록' : '변경 사항')}</P>
      <P soft>연결되면 한 번만 보내요. 다른 메이트가 먼저 바꿨다면 대기를 취소하세요.</P>
      <Btn small tone="plain" label="대기 취소" onPress={() => {
        discard(key, command.request_id);
        client.setQueryData(['queue', key], pending(key));
      }} />
    </Card>)}
    {!list.length && <Card tone="mint">
      <P bold>{filter === 'done' ? '아직 완료한 퀘스트가 없어요' : filter === 'held' ? '보류한 퀘스트가 없어요'
        : data.quests.length ? '지금 진행 중인 퀘스트가 없어요' : '하고 싶은 일을 퀘스트로 만들어요'}</P>
      {filter === 'open' && <P soft>{data.quests.length
        ? [progress.done && `완료 ${progress.done}개`, data.quests.length - progress.total && `보류 ${data.quests.length - progress.total}개`]
          .filter(Boolean).join(' · ') + '는 위의 ‘완료’·‘보류’ 탭에서 볼 수 있어요.'
        : '장소를 검색하거나 지도를 길게 눌러 장소를 고른 뒤 ‘퀘스트 만들기’를 눌러요. 장소 없이도 만들 수 있어요.'}</P>}
      {filter === 'open' && <Btn label={data.quests.length ? '새 퀘스트 추가' : '퀘스트 만들기'} icon="plus"
        onPress={() => game.open({ type: 'quest-edit' }, 'full')} />}
    </Card>}
    {list.map((q, i) => <QuestCard key={q.id} quest={q} phase={phaseIn(q)} ordering={ordering}
      first={i === 0} last={i === list.length - 1} />)}
    {(data.schema ?? 0) < 3 && data.quests.length > 1 && <P soft>순서 바꾸기는 서버에 새 마이그레이션(202612200001)이 적용되면 켜져요.</P>}
  </>;
}

function QuestCard({ quest: q, phase, ordering, first, last }: { quest: Quest; phase: Phase; ordering: boolean;
  first: boolean; last: boolean }) {
  const game = useGame();
  const { data, busy, act, queue } = game.ready!;
  const waiting = queue.some(c => c.payload.id === q.id);
  const need = needOf(q, data, game.me);
  const members = data.members.map(m => m.user_id);
  const crew = crewOf(q, members);
  const done = q.done_by ?? [];
  const mine = crew.includes(game.me);
  const mineDone = done.includes(game.me);
  const reorder = async (step: -1 | 1) => {
    // Only open quests are shown; move among them while keeping everything else in place.
    const all = data.quests.map(x => x.id);
    const open = data.quests.filter(x => isOpen(phaseOf(x, data.visits))).map(x => x.id);
    const next = swapped(all, q.id, open[open.indexOf(q.id) + step]);
    if (next) await act('quest_reorder', { before: all, ids: next });
  };
  const remove = () => confirmAction('퀘스트를 삭제할까요?', q.name, () => void act('quest_delete', { id: q.id, revision: q.revision }), '삭제');
  return <View style={{ gap: 6 }}>
    <QuestLine quest={q} />
    {isOpen(phase) && <Text style={{ color: color.muted, ...type.caption, paddingLeft: 4 }}>{`완료 조건 · ${proofLabel(q, data.places)}`}</Text>}
    {(q.together || q.audience === 'me' || q.audience === 'members') && <Row style={{ paddingLeft: 4 }}>
      <Icon name="users" size={14} color={color.muted} />
      <Text style={{ color: color.muted, ...type.caption, flex: 1 }}>
        {q.audience === 'me' ? `${q.created_by === game.me ? '나' : member(data, q.created_by ?? '')}만의 퀘스트`
          : crew.map(id => (id === game.me ? '나' : member(data, id)) + (q.together && done.includes(id) ? ' ✓' : '')).join(', ')}
        {q.together ? ` · 함께 완료 ${done.filter(id => crew.includes(id)).length}/${crew.length}` : ''}
</Text>
    </Row>}
    <Row style={{ paddingLeft: 4 }}>
      {waiting && <Text style={{ color: color.accentInk, ...type.caption }}>연결 대기 중</Text>}
      {!waiting && phase === 'done' && <SmallAction icon="undo" label="완료 취소" disabled={busy}
        onPress={() => confirmAction('완료를 취소할까요?', '받은 경험치도 함께 돌려놔요.', () => void game.setStatus(q, 'NOT_STARTED'))} />}
      {!waiting && phase === 'done' && <SmallAction icon="edit" label="기록" onPress={() => game.open({ type: 'record', saved: q.saved_id, quest: q,
        kind: categories[game.savedPlace(q.saved_id)?.category ?? 'other'].record }, 'full')} />}
      {!waiting && phase === 'held' && <SmallAction icon="play" label="다시 하기" disabled={busy} onPress={() => void game.setStatus(q, 'NOT_STARTED')} />}
      {!waiting && isOpen(phase) && <>
        {/* Quests at a place complete only after a real arrival there; the map card offers that step. */}
        {mine && !mineDone && phase !== 'arrived' && need !== 'arrival' && <SmallAction icon={need === 'photo' ? 'camera' : need === 'record' ? 'edit' : 'check'}
          label={(need === 'photo' ? '사진 올리고 ' : need === 'record' ? '기록하고 ' : '') + (q.together ? '내 몫 완료' : '완료')}
          disabled={busy} onPress={() => void game.complete(q)} />}
        {q.together && mineDone && <Text style={{ color: color.secondaryInk, ...type.caption }}>내 몫 완료 · 다른 사람을 기다려요</Text>}
        {!mine && <Text style={{ color: color.muted, ...type.caption }}>내가 맡은 퀘스트가 아니에요</Text>}
        {phase === 'moving' && <SmallAction icon="undo" label="예정으로" disabled={busy} onPress={() => void game.setStatus(q, 'NOT_STARTED')} />}
        <SmallAction icon="hold" label="보류" disabled={busy} onPress={() => void game.setStatus(q, 'SKIPPED')} />
        <SmallAction icon="edit" label="수정" onPress={() => game.open({ type: 'quest-edit', quest: q }, 'full')} />
        <SmallAction icon="trash" label="삭제" disabled={busy} onPress={remove} />
        {ordering && <>
          <SmallAction icon="up" label="위로" hideLabel disabled={busy || first} onPress={() => void reorder(-1)} />
          <SmallAction icon="down" label="아래로" hideLabel disabled={busy || last} onPress={() => void reorder(1)} />
        </>}
      </>}
    </Row>
  </View>;
}

function SmallAction({ icon, label, onPress, disabled, hideLabel }: { icon: string; label: string; onPress: () => void;
  disabled?: boolean; hideLabel?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} hitSlop={4}
    style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 4, height: 34, paddingHorizontal: 10,
      borderRadius: radius.pill, backgroundColor: pressed ? color.line : '#F6EFE5', opacity: disabled ? 0.35 : 1 })}>
    <Icon name={icon} size={15} color={color.text} />
    {!hideLabel && <Text style={{ color: color.text, fontSize: 12, fontWeight: '700' }}>{label}</Text>}
  </Pressable>;
}

function tripDays(start: string, end: string) {
  const out: string[] = [];
  const d = new Date(start + 'T00:00:00Z');
  for (let i = 0; i < 31 && d.toISOString().slice(0, 10) <= end; i++) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

export function QuestEditor({ quest, saved }: { quest?: Quest; saved?: string | null }) {
  const game = useGame();
  const ready = game.ready;
  const initialPlace = game.savedPlace(quest?.saved_id ?? saved ?? null);
  const [kind, setKind] = useState<QuestType>(quest ? typeOf(quest, initialPlace) : initialPlace ? typeOf({}, initialPlace) : 'visit');
  const [name, setName] = useState(quest?.name ?? '');
  const [description, setDescription] = useState(quest?.description ?? '');
  const [main, setMain] = useState(quest?.kind === 'MAIN');
  const [place, setPlace] = useState<string | null>(quest?.saved_id ?? saved ?? null);
  const [menu, setMenu] = useState(quest?.menu ?? '');
  const [budget, setBudget] = useState(quest?.budget != null ? String(quest.budget) : '');
  const [currency, setCurrency] = useState(quest?.budget_currency ?? 'JPY');
  const [day, setDay] = useState(quest?.due ?? '');
  const [more, setMore] = useState(!!(quest?.description || quest?.menu || quest?.budget));
  const [audience, setAudience] = useState<Audience>(quest?.audience ?? 'all');
  const [assignees, setAssignees] = useState<string[]>(quest?.assignees ?? []);
  const [proof, setProof] = useState<Proof>(quest?.proof === 'manual' ? 'record' : quest?.proof ?? 'auto');
  const [together, setTogether] = useState(quest?.together ?? false);
  if (!ready) return <P soft>여행을 선택하면 퀘스트를 만들 수 있어요.</P>;
  const { data, busy, act, trip } = ready;
  const days = tripDays(trip.start_date, trip.end_date);
  const dayOk = !day || (validDate(day) && day >= trip.start_date && day <= trip.end_date);
  const budgetOk = !budget.trim() || (/^\d+(\.\d{1,3})?$/.test(budget.trim()) && +budget > 0);
  // One quest per name and place: the same mission twice would split progress and double the reward.
  const duplicate = duplicateOf(data.quests, name, place, quest?.id);
  const peopleOk = audience !== 'members' || assignees.length > 0;
  // GPS proof needs a place on the map to arrive at.
  const proofOk = proof !== 'gps' || game.savedPlace(place)?.lat != null;
  const valid = name.trim().length > 0 && name.trim().length <= 80 && dayOk && budgetOk && !duplicate && peopleOk && proofOk;
  const shared = (data.schema ?? 0) >= 4;
  const back = () => game.open(place ? { type: 'place', saved: place } : { type: 'quests' }, 'half');
  async function save() {
    const result = await act(quest ? 'quest_edit' : 'quest_create', {
      id: quest?.id, revision: quest?.revision, name: name.trim(), description, kind: main ? 'MAIN' : 'SUB',
      priority: main ? 5 : 3, reward: quest?.reward ?? (main ? 200 : 100), saved_id: place, day: day || null,
      menu: menu.trim() || null, activity: quest?.activity ?? null, category: kind,
      budget: budget.trim() || null, budget_currency: budget.trim() ? currency : null,
      ...(shared ? { target: audience, assignees: audience === 'members' ? assignees : [], proof,
        together: audience !== 'me' && together } : {}),
    });
    if (!result) return;
    game.toast(quest ? '퀘스트를 고쳤어요' : '새 퀘스트가 생겼어요');
    const at = game.savedPlace(place);
    if (!quest && at) game.stage.perform(game.stage.frame().actors.map(a => a.id), 'love', 1600);
    back();
  }
  return <>
    <Section title="① 어떤 퀘스트인가요?">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {questTypeOrder.map(t => {
          const on = kind === t;
          return <Pressable key={t} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={questTypes[t].label}
            onPress={() => setKind(t)} style={{ width: '31%', flexGrow: 1, minHeight: 64, borderRadius: radius.lg, alignItems: 'center',
              justifyContent: 'center', gap: 4, borderWidth: on ? 2 : 1, borderColor: on ? color.primary : color.line,
              backgroundColor: on ? color.primarySoft : color.surface }}>
            <Icon name={questTypes[t].icon} size={22} color={on ? color.primaryInk : color.text} active={on} />
            <Text style={{ color: on ? color.primaryInk : color.text, fontSize: 12, fontWeight: '800' }}>{questTypes[t].label}</Text>
          </Pressable>;
        })}
      </View>
    </Section>
    <Section title="② 무엇을 할까요?" />
    <Input label="퀘스트 이름" value={name} maxLength={80} placeholder={questTypes[kind].hint} onChangeText={setName} />
    {duplicate && <Card tone="butter">
      <P bold>이미 같은 퀘스트가 있어요</P>
      <P soft>{`‘${duplicate.name}’ · ${phases[phaseOf(duplicate, data.visits)].label}. 같은 장소에 같은 퀘스트는 하나만 만들 수 있어요.`}</P>
      <Btn small tone="plain" label="그 퀘스트 보기" onPress={() => game.open({ type: 'quest-edit', quest: duplicate }, 'full')} />
    </Card>}
    <Row>{ideas[kind].filter(s => !duplicateOf(data.quests, s, place, quest?.id))
      .map(s => <Chip key={s} label={s} onPress={() => setName(s)} />)}</Row>

    <Section title="③ 어디서?">
      <Row>
        <Chip label="장소 없음" active={!place} onPress={() => setPlace(null)} />
        {data.places.slice(0, 30).map(p => <Chip key={p.id} icon={categories[p.category].icon} label={placeName(data, p.id)}
          active={place === p.id} onPress={() => setPlace(p.id)} />)}
      </Row>
      {!data.places.length && <P soft>장소는 지도에서 검색하거나 길게 눌러 추가해요. 한 장소에 퀘스트 여러 개를 만들 수 있어요.</P>}
    </Section>

    <Section title="④ 언제?">
      <Row>
        <Chip label="언제든" active={!day} onPress={() => setDay('')} />
        {days.map((d, i) => <Chip key={d} label={`Day ${i + 1} · ${d.slice(5).replace('-', '/')}`} active={day === d} onPress={() => setDay(d)} />)}
      </Row>
    </Section>

    {shared && data.members.length > 1 && <Section title="⑤ 누가 할까요?">
      <Row>
        <Chip icon="users" label="모두" active={audience === 'all'} onPress={() => setAudience('all')} />
        <Chip label="나만" active={audience === 'me'} onPress={() => { setAudience('me'); setTogether(false); }} />
        <Chip label="골라서" active={audience === 'members'} onPress={() => setAudience('members')} />
      </Row>
      {audience === 'members' && <Row>{data.members.map(m => {
        const on = assignees.includes(m.user_id);
        return <Chip key={m.user_id} label={m.user_id === game.me ? '나' : member(data, m.user_id)} active={on}
          onPress={() => setAssignees(a => on ? a.filter(x => x !== m.user_id) : [...a, m.user_id])} />;
      })}</Row>}
      {audience !== 'me' && <Chip icon="check" label={together ? '모두 각자 완료해야 끝나요' : '한 명만 완료해도 끝나요'} active={together}
        onPress={() => setTogether(!together)} />}
      <P soft>{together ? '맡은 사람마다 각자 인증하고, 각자 경험치를 한 번씩 받아요. 모두 끝나면 퀘스트가 완료돼요.'
        : '맡은 사람 중 누구든 완료하면 끝나요. 경험치는 완료한 사람이 한 번 받아요.'}</P>
    </Section>}
    {shared && <Section title="완료 조건">
      <Row>{proofs.map(p => <Chip key={p.id} label={p.label} active={proof === p.id} onPress={() => setProof(p.id)} />)}</Row>
      <P soft>{proofs.find(p => p.id === proof)?.hint}</P>
      {!proofOk && <P bold>GPS 도착으로 확인하려면 ③에서 지도에 있는 장소를 골라 주세요.</P>}
    </Section>}

    <Pressable accessibilityRole="button" onPress={() => setMore(!more)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36 }}>
      <Icon name={more ? 'up' : 'down'} size={16} color={color.muted} />
      <Text style={{ color: color.muted, ...type.label }}>메모 · 메뉴 · 예산 · 메인 퀘스트 (선택)</Text>
    </Pressable>
    {more && <>
      <Input label="메모" value={description} maxLength={2000} multiline onChangeText={setDescription} placeholder="예: 줄이 길면 오픈 시간 맞춰 가기" />
      {kind === 'food' && <Input label="먹고 싶은 메뉴" value={menu} maxLength={80} placeholder="예: 장어덮밥" onChangeText={setMenu} />}
      <Row style={{ flexWrap: 'nowrap', alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}><Input label="예상 비용" value={budget} keyboardType="decimal-pad" placeholder="0" onChangeText={setBudget} /></View>
        <Row style={{ flexWrap: 'nowrap', paddingBottom: 4 }}>
          {['JPY', 'KRW'].map(c => <Chip key={c} label={c === 'JPY' ? '엔' : '원'} active={currency === c} onPress={() => setCurrency(c)} />)}
        </Row>
      </Row>
      <Chip icon="star" label={main ? '메인 퀘스트 (보상 200 XP)' : '메인 퀘스트로 만들기'} active={main} tone="butter" onPress={() => setMain(!main)} />
    </>}
    {!budgetOk && <P soft>비용은 숫자로 입력하세요.</P>}
    <Row>
      <Btn grow label={quest ? '저장' : '퀘스트 만들기'} icon="check" disabled={busy || !valid} onPress={save} />
      <Btn tone="plain" label="취소" onPress={back} />
    </Row>
  </>;
}
