// A quest, small: what it is, where, who is in it, and the one next step. Opened from the tracker or a pin without
// leaving the map. QuestDone is the quick way to finish one, fitted to its kind.
import { useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import { Icon } from '@/components/Icon';
import { color, radius, spacing, type } from '@/theme/tokens';
import { member } from '@/types/adventure';
import { avatarOf } from '../characters';
import { located } from '../dex';
import { useGame } from '../game';
import { metres } from '../motion';
import { distanceLabel, isOpen, needOf, phaseOf, phases, proofLabel, questTypes, typeOf } from '../quests';
import { Btn, Card, Footer, Input, P, Pill, Row, Stars } from '../ui';
import { Portrait } from './AvatarView';
import { NextStep } from './NextStep';
import { peopleLine, Whose } from './Whose';

export function QuestSheet({ id }: { id: string }) {
  const game = useGame();
  const ready = game.ready;
  const quest = ready?.data.quests.find(q => q.id === id);
  if (!ready || !quest) return <P soft>이 퀘스트를 찾을 수 없어요. 다른 메이트가 지웠을 수 있어요.</P>;
  const { data } = ready;
  const place = game.savedPlace(quest.saved_id);
  const kind = typeOf(quest, place);
  const phase = phaseOf(quest, data.visits);
  const me = game.stage.get(game.me)?.point;
  const away = me && place && located(place) ? metres(me, [place.lng, place.lat]) : null;
  const routed = game.goal?.quest === quest.id ? game.goal : null;
  const crew = quest.together ? quest.crew ?? [] : [];
  const done = quest.done_by ?? [];
  const need = needOf(quest, data, game.me);
  const tracked = game.tracked === quest.id;
  return <>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
      <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: tracked ? color.secondary : color.primarySoft,
        alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={tracked ? 'star' : questTypes[kind].icon} size={24} color={tracked ? color.text : color.primaryInk} active filled={tracked} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text accessibilityRole="header" style={{ color: color.text, fontSize: 19, lineHeight: 25, fontWeight: '800', letterSpacing: -0.4 }}>{quest.name}</Text>
        <Row>
          <Pill label={phases[phase].label} tone={phases[phase].tone} />
          <Pill label={`+${quest.reward} XP`} tone="accent" icon="star" />
          {data.members.length > 1 && <Whose quest={quest} />}
        </Row>
      </View>
    </View>
    <Card>
      <Row style={{ flexWrap: 'nowrap' }}>
        <Icon name="pin" size={16} color={color.muted} />
        <Text style={{ flex: 1, color: color.text, ...type.label }}>{place ? place.label || place.name : '장소 없는 퀘스트'}</Text>
        {routed ? <Text style={{ color: color.muted, ...type.caption }}>{routed.routed ? '도보 경로' : '직선'} {distanceLabel(routed.metres)}</Text>
          : away != null && <Text style={{ color: color.muted, ...type.caption }}>직선 {distanceLabel(away)}</Text>}
      </Row>
      <P soft>{need === 'arrival' ? '그 장소에 실제로 도착하면 완료할 수 있어요.' : need === 'photo' ? '사진을 올리면 완료돼요.'
        : need === 'record' ? '한 줄 기록을 남기면 완료돼요.' : phase === 'done' ? '완료한 퀘스트예요.' : `완료 조건: ${proofLabel(quest, data.places)}`}</P>
      {!!quest.description && <P soft>{quest.description}</P>}
      {data.members.length > 1 && <P soft>{peopleLine(quest, data, game.me)}</P>}
    </Card>
    {crew.length > 1 && <Card>
      <Text style={{ color: color.muted, ...type.label }}>함께 진행 {done.filter(d => crew.includes(d)).length}/{crew.length}</Text>
      <Row>{crew.map(who => {
        const look = avatarOf(data.members.find(m => m.user_id === who));
        const ok = done.includes(who);
        return <View key={who} accessibilityLabel={`${member(data, who)} ${ok ? '완료' : '진행 중'}`}
          style={{ alignItems: 'center', gap: 2, padding: 6, borderRadius: radius.md, backgroundColor: ok ? color.primarySoft : color.sunken }}>
          <Portrait model={look.model} look={look.look} size={40} mood={ok ? 'happy' : 'basic'} />
          <Text style={{ color: color.text, fontSize: 12, fontWeight: '700' }}>{member(data, who)}</Text>
          <Text style={{ color: ok ? color.primaryInk : color.muted, fontSize: 11, fontWeight: '800' }}>{ok ? '✓ 완료' : '진행 중'}</Text>
        </View>;
      })}</Row>
    </Card>}
    {isOpen(phase) && <Row>
      {!tracked && <Btn grow small tone="butter" icon="star" label="이 퀘스트 추적" onPress={() => game.track(quest.id)} />}
      <Btn grow small tone="plain" icon="pin" label={game.pinned === quest.id ? '고정 해제' : '항상 먼저 보기'}
        onPress={() => game.pin(game.pinned === quest.id ? null : quest.id)} />
      <Btn grow small tone="plain" icon="hold" label="보류" disabled={ready.busy} onPress={() => void game.setStatus(quest, 'SKIPPED')} />
    </Row>}
    {phase === 'held' && <Btn tone="mint" icon="play" label="다시 하기" disabled={ready.busy} onPress={() => void game.setStatus(quest, 'NOT_STARTED')} />}
    {phase === 'done' && <Btn tone="mint" icon="memory" label="기록 보기 · 쓰기" onPress={() => { const written = data.experiences.find(e => e.quest_id === quest.id);
      game.open(written ? { type: 'record', existing: written } : { type: 'record', saved: quest.saved_id, quest }, 'full'); }} />}
    <Row>
      <Btn grow small tone="plain" icon="edit" label="수정" onPress={() => game.open({ type: 'quest-edit', quest }, 'full')} />
      <Btn grow small tone="plain" icon="trash" label="삭제" disabled={ready.busy} onPress={() => void game.removeQuest(quest)} />
    </Row>
    {isOpen(phase) && <Footer>
      {need !== 'arrival' ? <><Btn grow icon="check" label={need === 'photo' ? '사진 올리고 완료' : need === 'record' ? '기록하고 완료' : '완료하기'} disabled={ready.busy}
        onPress={() => need === null ? void game.complete(quest) : game.open({ type: 'quest-done', id: quest.id }, 'half')} />
        {place && phase !== 'arrived' && <NextStep quest={quest} phase={phase} />}</>
        : <NextStep quest={quest} phase={phase} wide />}
    </Footer>}
  </>;
}

/**
 * Finish a quest the quick way. Visit: arrive. Food: a rating (and the dish). Photo: a photo. Shop: what was bought.
 * Free: one line. "일단 완료하고 나중에 기록" is offered only where the quest needs no proof: proof is never skipped.
 */
export function QuestDone({ id }: { id: string }) {
  const game = useGame();
  const ready = game.ready;
  const [line, setLine] = useState('');
  const [stars, setStars] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const quest = ready?.data.quests.find(q => q.id === id);
  if (!ready || !quest) return <P soft>이 퀘스트를 찾을 수 없어요.</P>;
  const place = game.savedPlace(quest.saved_id);
  const kind = typeOf(quest, place);
  const need = needOf(quest, ready.data, game.me);
  const busy = ready.busy;
  const record = (k: 'food' | 'sight' | 'shop' | 'other', proof?: 'photo' | 'record') =>
    game.open({ type: 'record', saved: quest.saved_id, quest, kind: k, proof }, 'full');
  if (need === 'arrival') return <>
    <Card tone="butter"><P bold>먼저 그 장소에 도착해야 해요</P>
      <P soft>위치를 켜고 {place?.label || place?.name || '장소'} 근처에서 ‘도착’을 누르면 완료할 수 있어요.</P></Card>
    {place && <Btn label="도착 확인" icon="pin" disabled={busy} onPress={() => void game.arrive(place.id, false)} />}
  </>;
  const hint = { visit: '도착했으니 완료할 수 있어요.', food: '별점과 메뉴만 남기면 돼요.', photo: '사진 한 장이면 완료돼요.',
    shop: '무엇을 샀는지 한 줄이면 돼요.', experience: '어땠는지 한 줄 남겨요.', free: '한 줄 기록으로 완료해요.' }[kind];
  return <>
    <Text accessibilityRole="header" style={{ color: color.text, fontSize: 18, fontWeight: '800' }}>{quest.name}</Text>
    <P soft>{hint}</P>
    {need === 'photo' && <Btn label="사진 올리고 완료" icon="camera" disabled={busy} onPress={() => record(kind === 'food' ? 'food' : 'sight', 'photo')} />}
    {need === 'record' && <>
      {/* The record is the proof: one line (or stars) saved here completes the quest; the full diary stays one tap away. */}
      {kind === 'food' && <Stars label="별점" value={stars} onChange={setStars} />}
      <Input label={kind === 'shop' ? '산 물건 (선택)' : '한 줄 기록 (선택)'} value={line} onChangeText={setLine} maxLength={300}
        placeholder={kind === 'shop' ? '예: 손목시계' : '예: 푸딩이 최고였다'} />
      <Btn label="기록하고 완료" icon="check" disabled={busy || saving} onPress={async () => {
        setSaving(true);
        try {
          const k = kind === 'food' ? 'food' : kind === 'shop' ? 'shop' : 'other';
          const result = await ready.act('record', { kind: k, together: ready.data.members.length > 1, rating: stars,
            title: k === 'shop' && line.trim() ? line.trim().slice(0, 80) : null, body: k !== 'shop' && line.trim() ? line.trim() : null,
            amount: null, currency: null, visited_at: new Date().toISOString(), saved_id: quest.saved_id, quest_id: quest.id, manual: true,
            simulated: false });
          if (!result) return;
          if (result.queued) { game.toast('오프라인이라 기록을 보관했어요. 연결되면 완료돼요'); return; }
          await game.complete(quest, true, true);
        } finally { setSaving(false); }
      }} />
      <Btn small tone="plain" icon="edit" label="자세히 쓰기" onPress={() => record(kind === 'food' ? 'food' : kind === 'shop' ? 'shop' : 'other', 'record')} />
    </>}
    {need === null && <>
      <Btn label="완료하기" icon="check" disabled={busy} onPress={() => void game.complete(quest)} />
      <P soft>완료하면 기록 화면이 열려요. 지금 쓰지 않고 ‘나중에 쓰기’를 눌러도 돼요.</P>
    </>}
    {need !== null && <P soft>이 퀘스트는 {need === 'photo' ? '사진' : '기록'}이 완료 조건이라 건너뛸 수 없어요.</P>}
  </>;
}
