import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeInDown, LinearTransition, useAnimatedProps, useReducedMotion, useSharedValue, withTiming }
  from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { Text } from '@/components/Text';
import { Icon } from '@/components/Icon';
import { tripToday, validDate } from '@/features/trips/model';
import { confirmAction } from '@/lib/dialog';
import { discard, pending, read, remember } from '@/services/offline';
import { level } from '@/features/gamification/rules';
import { color, motion, radius, shadow, spacing, type } from '@/theme/tokens';
import { member, placeName, type Audience, type Proof, type Quest, type QuestType } from '@/types/adventure';
import { avatarOf } from '../characters';
import { useGame } from '../game';
import { categories } from '../places';
import { metres } from '../motion';
import { crewOf, duplicateOf, isOpen, needOf, phaseOf, phases, progressOf, proofLabel, proofs, questTypeOrder, questTypes, swapped, typeOf, type Phase } from '../quests';
import { Btn, Card, Chip, Empty, Input, P, Press, Row, Section, Segments, Xp } from '../ui';
import { Portrait } from './AvatarView';
import { bookOrder, rowsOf } from '../quest-flow';
import { distanceLabel } from '../quests';
import { QuestThumb } from './QuestThumb';
import { StayQuestRow } from '../StayQuest';

type Filter = 'today' | 'near' | 'together' | 'all' | 'done';
/** "내 주변": open quests within this straight-line distance. */
const NEAR = 1500;
const ideas: Record<QuestType, string[]> = {
  visit: ['전망대 올라가기', '현지 시장 구경하기', '기념 스탬프 찍기'],
  food: ['현지 라멘 먹고 별점 남기기', '디저트 하나씩 나눠 먹기', '메뉴판에서 모르는 음식 시켜보기'],
  photo: ['간판 앞에서 단체 사진 찍기', '야경 배경으로 사진 찍기', '서로 몰래 찍어주기'],
  shop: ['서로 기념품 골라주기', '편의점 간식 털기', '맞춤 아이템 하나 사기'],
  experience: ['야경 보면서 산책하기', '유카타 입어보기', '오락실에서 인형 뽑기'],
  free: ['강가 벤치에서 쉬어가기', '새로운 골목 걷기', '길거리 공연 보기'],
};

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** Progress ring that fills to its value when the quest book opens or a quest is completed. */
function Ring({ value, size = 64, label }: { value: number; size?: number; label: string }) {
  const reduced = useReducedMotion();
  const r = size / 2 - 5;
  const length = 2 * Math.PI * r;
  const v = useSharedValue(reduced ? value : 0);
  useEffect(() => { v.set(reduced ? value : withTiming(value, { duration: motion.slow * 2.2 })); }, [value, reduced, v]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: length * (1 - v.get()) }));
  return <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
      <Circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.22)" strokeWidth={7} fill="none" />
      <AnimatedCircle cx={size / 2} cy={size / 2} r={r} stroke={color.accent} strokeWidth={7} fill="none" strokeLinecap="round"
        strokeDasharray={`${length} ${length}`} animatedProps={props} />
    </Svg>
    <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '800' }}>{label}</Text>
  </View>;
}

/** The faces of the people a quest belongs to, overlapping a little. */
function Crew({ ids, done }: { ids: string[]; done: string[] }) {
  const game = useGame();
  const data = game.ready!.data;
  return <View style={{ flexDirection: 'row' }}>
    {ids.slice(0, 4).map((id, i) => {
      const m = data.members.find(x => x.user_id === id);
      const look = avatarOf(m);
      return <View key={id} style={{ width: 24, height: 24, borderRadius: 9, marginLeft: i ? -7 : 0, overflow: 'hidden',
        borderWidth: 1.5, borderColor: done.includes(id) ? color.primary : color.surface, backgroundColor: color.accentSoft,
        alignItems: 'center', justifyContent: 'center' }}>
        <Portrait model={look.model} look={look.look} size={22} />
      </View>;
    })}
  </View>;
}

export function QuestPanel() {
  const game = useGame();
  const ready = game.ready;
  const client = useQueryClient();
  const [filter, setFilter] = useState<Filter>('today');
  const [showDone, setShowDone] = useState(false);
  const [quiet, setQuiet] = useState(() => read<boolean>('discovery-off-' + game.me) === true);
  if (!ready) return <P soft>여행을 선택하면 퀘스트를 만들 수 있어요.</P>;
  const { data, trip } = ready;
  const { queue, key } = game.state;
  const phaseIn = (q: Quest) => phaseOf(q, data.visits);
  const today = tripToday(trip);
  // The journal: pinned first, then under way, ready, today, the rest; completed last (folded away in 전체).
  const rows = bookOrder(rowsOf(data, game.me, game.stage.get(game.me)?.point ?? null), new Set(game.pinned ? [game.pinned] : []), today);
  const distances = new Map(rows.map(r => [r.quest.id, r.distance]));
  const membersAll = data.members.map(m => m.user_id);
  const shared = (q: Quest) => q.audience !== 'me' && crewOf(q, membersAll).length > 1;
  const anyToday = data.quests.some(q => q.due === today);
  const picked = rows.map(r => r.quest).filter(q => {
    const p = phaseIn(q);
    if (filter === 'done') return p === 'done';
    if (filter === 'all') return true;
    if (!isOpen(p)) return false;
    if (filter === 'today') return anyToday ? q.due === today || p === 'moving' || p === 'arrived' : true;
    if (filter === 'near') { const d = distances.get(q.id); return d != null && d <= NEAR; }
    return shared(q);
  });
  const list = filter === 'near' ? [...picked].sort((a, b) => (distances.get(a.id) ?? 0) - (distances.get(b.id) ?? 0)) : picked;
  const folded = filter === 'all' && !showDone ? list.filter(q => phaseIn(q) === 'done').length : 0;
  const shown = folded ? list.filter(q => phaseIn(q) !== 'done') : list;
  // The 묵을곳 quest is everybody's: with the open ones until it is done, then with the finished ones.
  const required = game.stayQuest && (game.stayQuest.done ? filter === 'done' || filter === 'all' && showDone : filter !== 'near' && filter !== 'done')
    ? game.stayQuest : null;
  const lv = level(data.xp);
  const completed = data.quests.filter(q => q.status === 'COMPLETED').length;
  const todays = data.quests.filter(q => q.due === today);
  const scope = todays.length ? todays : data.quests;
  const progress = progressOf(scope);
  const left = scope.filter(q => isOpen(phaseIn(q)));
  const reward = left.reduce((sum, q) => sum + (q.reward ?? 0), 0);
  const ordering = (data.schema ?? 0) >= 3 && filter === 'all';
  const members = membersAll;
  const sections: { title: string; quests: Quest[] }[] = [{ title: '', quests: shown }];
  return <>
    {data.quests.length > 0 && <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg, padding: spacing.lg,
      borderRadius: radius.lg + 2, backgroundColor: color.primary, borderBottomWidth: 4, borderBottomColor: color.primaryInk }}>
      <Ring value={progress.fraction} label={`${progress.done}/${progress.total}`} />
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={{ color: 'rgba(255,255,255,0.8)', ...type.eyebrow }}>{todays.length ? '오늘의 모험' : '이번 여행의 모험'}</Text>
        <Text style={{ color: '#FFFFFF', fontSize: 18, fontWeight: '800', letterSpacing: -0.3 }}>
          {left.length ? `${left.length}개 남았어요` : '모두 해냈어요!'}</Text>
        <Text style={{ color: 'rgba(255,255,255,0.86)', ...type.caption }}>
          {`${progress.done}/${progress.total} 완료`}{reward > 0 ? ` · 다 끝내면 +${reward} XP` : ''}</Text>
        <Text style={{ color: '#FFFFFF', ...type.caption, fontWeight: '800' }}>Lv.{lv.rank} · {data.xp} XP · 지금까지 {completed}개 완료</Text>
      </View>
      <Crew ids={members} done={[]} />
    </View>}
    <Segments value={filter} onChange={setFilter} options={[
      { id: 'today', label: '오늘' }, { id: 'near', label: '내 주변' }, { id: 'together', label: '함께' }, { id: 'all', label: '전체' },
      { id: 'done', label: '완료' }]} />
    <Row>
      <Chip icon={quiet ? 'eyeOff' : 'bell'} label={quiet ? '근처 퀘스트 알림 꺼짐' : '근처 퀘스트 알림 켜짐'} active={!quiet}
        onPress={() => { remember('discovery-off-' + game.me, !quiet); setQuiet(!quiet); }} />
      {game.phase === 'ACTIVE' && <Chip icon="moon" label="오늘 마무리" onPress={() => game.open({ type: 'day-end' }, 'full')} />}
      {(data.schema ?? 0) >= 4 && trip.end_date > trip.start_date && <Chip icon="bed" label="묵을곳" onPress={() => game.open({ type: 'stay' }, 'full')} />}
    </Row>
    {queue.map(command => <Card key={command.request_id} tone="butter">
      <P>연결 대기 · {data.quests.find(q => q.id === command.payload.id)?.name ?? (command.operation === 'record' ? '여행 기록' : '변경 사항')}</P>
      <P soft>연결되면 한 번만 보내요. 다른 메이트가 먼저 바꿨다면 대기를 취소하세요.</P>
      <Btn small tone="plain" label="대기 취소" onPress={() => {
        discard(key, command.request_id);
        client.setQueryData(['queue', key], pending(key));
      }} />
    </Card>)}
    {required && <StayQuestRow quest={required} card />}
    {!list.length && !(filter === 'done' && required) && <Empty icon={filter === 'done' ? 'check' : filter === 'near' ? 'locate' : 'flag'}
      title={filter === 'done' ? '아직 완료한 퀘스트가 없어요' : filter === 'near' ? `${distanceLabel(NEAR)} 안에 진행할 퀘스트가 없어요`
        : filter === 'together' ? '함께 하는 퀘스트가 없어요'
        : data.quests.length ? '지금 진행 중인 퀘스트가 없어요' : '하고 싶은 일을 퀘스트로 만들어요'}
      hint={filter === 'near' ? '위치를 켜면 가까운 순서로 보여요.' : filter !== 'today' ? undefined : data.quests.length
        ? [progressOf(data.quests).done && `완료 ${progressOf(data.quests).done}개`,
          data.quests.length - progressOf(data.quests).total && `보류 ${data.quests.length - progressOf(data.quests).total}개`]
          .filter(Boolean).join(' · ') + '는 위의 ‘완료’·‘보류’ 탭에서 볼 수 있어요.'
        : '장소를 검색하거나 지도를 길게 눌러 고른 뒤 만들어요. 장소 없이도 만들 수 있어요.'}
      action={filter !== 'done' ? <Btn label={data.quests.length ? '새 퀘스트 추가' : '퀘스트 만들기'} icon="plus"
        onPress={() => game.open({ type: 'quest-quick' }, 'half')} /> : undefined} />}
    {sections.map(section => <View key={section.title || 'all'} style={{ gap: spacing.sm + 2 }}>
      {!!section.title && <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 2, marginTop: 2 }}>
        <Text accessibilityRole="header" style={{ color: color.muted, ...type.label }}>{section.title}</Text>
        <Text style={{ color: color.muted, ...type.label }}>{section.quests.length}</Text>
      </View>}
      {section.quests.map((q, i) => <QuestCard key={q.id} quest={q} phase={phaseIn(q)} ordering={ordering}
        prev={section.quests[i - 1]?.id} next={section.quests[i + 1]?.id} />)}
    </View>)}
    {folded > 0 && <Btn tone="plain" icon="down" label={`완료한 퀘스트 ${folded}개 보기`} onPress={() => setShowDone(true)} />}
    {(data.schema ?? 0) < 3 && data.quests.length > 1 && <P soft>순서 바꾸기는 서버에 새 마이그레이션(202612200001)이 적용되면 켜져요.</P>}
  </>;
}

function QuestCard({ quest: q, phase, ordering, prev, next }: { quest: Quest; phase: Phase; ordering: boolean;
  prev?: string; next?: string }) {
  const game = useGame();
  const { data, busy, act, queue } = game.ready!;
  const waiting = queue.some(c => c.payload.id === q.id);
  const need = needOf(q, data, game.me);
  const members = data.members.map(m => m.user_id);
  const crew = crewOf(q, members);
  const done = q.done_by ?? [];
  const mine = crew.includes(game.me);
  const mineDone = done.includes(game.me);
  const place = game.savedPlace(q.saved_id);
  const me = game.stage.get(game.me)?.point;
  const distance = me && place && place.lat != null && place.lng != null ? metres(me, [place.lng, place.lat]) : null;
  const together = q.audience !== 'me' && crew.length > 1;
  const finished = phase === 'done';
  // Moves within the chapter on screen: swaps this quest with its visible neighbour in the shared order.
  const reorder = async (other?: string) => {
    const all = data.quests.map(x => x.id);
    const order = other ? swapped(all, q.id, other) : null;
    if (order) await act('quest_reorder', { before: all, ids: order });
  };
  const remove = () => confirmAction('퀘스트를 삭제할까요?', q.name, () => void act('quest_delete', { id: q.id, revision: q.revision }), '삭제');
  const canComplete = !waiting && isOpen(phase) && mine && !mineDone && phase !== 'arrived' && need !== 'arrival';
  const completeLabel = (need === 'photo' ? '사진 올리고 ' : need === 'record' ? '기록하고 ' : '') + (q.together ? '내 몫 완료' : '완료');
  return <Animated.View entering={FadeInDown.duration(220)} layout={LinearTransition.springify().damping(20)}
    style={{ backgroundColor: color.surface, borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm,
      opacity: finished || phase === 'held' ? 0.78 : 1, ...shadow.card }}>
    {/* A ribbon on the spine: orange for quests we share, green for my own. */}
    <View style={{ position: 'absolute', left: 0, top: 16, width: 4, height: 30, borderTopRightRadius: 3, borderBottomRightRadius: 3,
      backgroundColor: finished ? color.lineStrong : together ? color.secondary : color.primary }} />
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
      <Pressable accessibilityRole="button" accessibilityLabel={q.name} style={{ flex: 1, flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}
        accessibilityHint="지도에 표시하고 자세히 봐요" onPress={() => game.showQuest(q.id)}>
        <QuestThumb quest={q} place={place} size={52} />
        <View style={{ flex: 1, gap: 5, minWidth: 0 }}>
          <Text numberOfLines={2} style={{ color: finished ? color.muted : color.text, fontSize: 15.5, lineHeight: 21, fontWeight: '700',
            letterSpacing: -0.2, textDecorationLine: finished ? 'line-through' : 'none' }}>{q.name}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            {!finished && q.reward > 0 && <Xp value={q.reward} />}
            <Text numberOfLines={1} style={{ flexShrink: 1, color: color.muted, ...type.caption }}>
              {isOpen(phase) ? `완료 조건 · ${proofLabel(q, data.places)}` : phases[phase].label}
              {place ? ` · ${place.label || place.name}` : ''}{distance != null && isOpen(phase) ? ` · 직선 ${distanceLabel(distance)}` : ''}</Text>
          </View>
        </View>
      </Pressable>
      {canComplete ? <Press label={completeLabel} disabled={busy} scaleTo={0.88}
        // Proof by record or photo: the quick sheet (one line, stars or a photo); otherwise complete at once.
        onPress={() => need === 'record' ? game.open({ type: 'quest-done', id: q.id }, 'half') : void game.complete(q)}
        style={{ width: 44, height: 44, borderRadius: 15, borderWidth: 2.5, borderColor: color.lineStrong,
          alignItems: 'center', justifyContent: 'center', backgroundColor: color.raised }}>
        <Icon name={need === 'photo' ? 'camera' : 'check'} size={20} color={color.faint} active />
      </Press> : finished ? <View accessibilityLabel="완료됨" style={{ width: 44, height: 44, borderRadius: 15, backgroundColor: color.primary,
        alignItems: 'center', justifyContent: 'center' }}><Icon name="check" size={22} color="#FFFFFF" active /></View> : null}
    </View>
    {(together || q.audience === 'members' || q.audience === 'me') && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 2 }}>
      <Crew ids={crew} done={q.together ? done : []} />
      <Text numberOfLines={1} style={{ color: color.muted, ...type.caption, flex: 1 }}>
        {q.audience === 'me' ? `${q.created_by === game.me ? '나' : member(data, q.created_by ?? '')}만의 퀘스트`
          : crew.map(id => (id === game.me ? '나' : member(data, id)) + (q.together && done.includes(id) ? ' ✓' : '')).join(', ')}
        {q.together ? ` · 함께 완료 ${done.filter(id => crew.includes(id)).length}/${crew.length}` : ''}</Text>
    </View>}
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
      {waiting && <Text style={{ color: color.accentInk, ...type.caption }}>연결 대기 중</Text>}
      {!waiting && finished && <SmallAction icon="undo" label="완료 취소" disabled={busy}
        onPress={() => confirmAction('완료를 취소할까요?', '받은 경험치도 함께 돌려놔요.', () => void game.setStatus(q, 'NOT_STARTED'))} />}
      {!waiting && finished && <SmallAction icon="edit" label="기록" onPress={() => game.open({ type: 'record', saved: q.saved_id, quest: q,
        kind: categories[game.savedPlace(q.saved_id)?.category ?? 'other'].record }, 'full')} />}
      {!waiting && phase === 'held' && <SmallAction icon="play" label="다시 하기" disabled={busy} onPress={() => void game.setStatus(q, 'NOT_STARTED')} />}
      {!waiting && isOpen(phase) && <>
        {/* Quests at a place complete only after a real arrival there; the map card offers that step. */}
        {q.together && mineDone && <Text style={{ color: color.primaryInk, ...type.caption }}>내 몫 완료 · 다른 사람을 기다려요</Text>}
        {!mine && <Text style={{ color: color.muted, ...type.caption }}>내가 맡은 퀘스트가 아니에요</Text>}
        <View style={{ flex: 1 }} />
        {phase === 'moving' && <SmallAction icon="undo" label="예정으로" hideLabel disabled={busy} onPress={() => void game.setStatus(q, 'NOT_STARTED')} />}
        <SmallAction icon="hold" label="보류" hideLabel disabled={busy} onPress={() => void game.setStatus(q, 'SKIPPED')} />
        <SmallAction icon="edit" label="수정" hideLabel onPress={() => game.open({ type: 'quest-edit', quest: q }, 'full')} />
        <SmallAction icon="trash" label="삭제" hideLabel disabled={busy} onPress={remove} />
        {ordering && <>
          <SmallAction icon="up" label="위로" hideLabel disabled={busy || !prev} onPress={() => void reorder(prev)} />
          <SmallAction icon="down" label="아래로" hideLabel disabled={busy || !next} onPress={() => void reorder(next)} />
        </>}
      </>}
    </View>
  </Animated.View>;
}

function SmallAction({ icon, label, onPress, disabled, hideLabel, primary }: { icon: string; label: string; onPress: () => void;
  disabled?: boolean; hideLabel?: boolean; primary?: boolean }) {
  return <View style={{ opacity: disabled ? 0.35 : 1 }}>
    <Press label={label} disabled={disabled} onPress={onPress} hitSlop={4} scaleTo={0.92}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 4, height: 34, minWidth: 34, justifyContent: 'center',
        paddingHorizontal: hideLabel ? 0 : 11, borderRadius: radius.sm, backgroundColor: primary ? color.primarySoft : color.sunken }}>
      <Icon name={icon} size={15} color={primary ? color.primaryInk : color.muted} />
      {!hideLabel && <Text style={{ color: primary ? color.primaryInk : color.text, fontSize: 12, fontWeight: '700' }}>{label}</Text>}
    </Press>
  </View>;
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
    if (!quest && result.id) { game.questAdded(result.id, name.trim()); return; }
    game.toast('퀘스트를 고쳤어요');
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
