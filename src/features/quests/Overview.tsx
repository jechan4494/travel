import { useEffect, useState } from 'react';
import { Alert, Text } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { Action, Field } from '@/components/Controls';
import { Board, Card, Copy, Row } from '@/components/Adventure';
import { tabs } from '@/constants/navigation';
import { useAdventure, type Ready } from '@/features/trips/useAdventure';
import { Summary } from '@/features/gamification/Summary';
import { level } from '@/features/gamification/rules';
import { validDate } from '@/features/trips/model';
import { discard, pending } from '@/services/offline';
import { placeName, type Quest, type Status } from '@/types/adventure';

const kinds = { MAIN: '메인', SUB: '서브', HIDDEN: '히든' };
const statuses = { NOT_STARTED: '시작 전', IN_PROGRESS: '진행 중', COMPLETED: '완료', SKIPPED: '건너뜀' };

export default function Overview() {
  const state = useAdventure();
  return <Board tab={tabs[1]} state={state}>{ready => <Quests state={ready} />}</Board>;
}

function Quests({ state }: { state: Ready }) {
  const { data, act, busy, queue, key } = state;
  const client = useQueryClient();
  const [editing, edit] = useState<Quest | null>();
  const [feedback, show] = useState('');
  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => show(''), 1800);
    return () => clearTimeout(timer);
  }, [feedback]);
  async function change(q: Quest, status: Status) {
    const result = await act('quest_status', { id: q.id, revision: q.revision, status });
    if (!result?.delta || result.delta <= 0) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    const up = level(data.xp + result.delta).rank > level(data.xp).rank;
    show((up ? '레벨 업!  ' : '퀘스트 완료  ') + '+' + result.delta + ' XP');
  }
  return <>
    <Card><Summary data={data} /></Card>
    {!!feedback && <Animated.View entering={FadeInDown.duration(250)}>
      <Animated.View entering={ZoomIn.duration(220)}><Text style={{ color: '#CA983B', fontSize: 24 }}>✓ {feedback}</Text></Animated.View>
    </Animated.View>}
    {queue.map(command => <Card key={command.request_id}>
      <Copy>완료 동기화 대기 · {data.quests.find(q => q.id === command.payload.id)?.name ?? '삭제된 퀘스트'}</Copy>
      <Copy>연결 시 재시도합니다. 다른 멤버가 변경했다면 대기를 지우고 다시 확인하세요.</Copy>
      <Action secondary title="대기 취소" onPress={() => {
        discard(key, command.request_id);
        client.setQueryData(['queue', key], pending(key));
      }} />
    </Card>)}
    {editing !== undefined ? <Editor current={editing} state={state} close={() => edit(undefined)} />
      : <Action title="퀘스트 만들기" onPress={() => edit(null)} />}
    {!data.quests.length && <Copy>여행에서 꼭 해 보고 싶은 일을 등록하세요. 장소 없이도 시작할 수 있어요.</Copy>}
    {data.quests.map(q => {
      const done = q.status === 'COMPLETED';
      const waiting = queue.some(command => command.payload.id === q.id);
      return <Card key={q.id}>
        <Copy gold>{kinds[q.kind]} · 중요도 {q.priority} · {statuses[q.status]} · {q.reward} XP</Copy>
        <Copy title>{q.name}</Copy>
        {!!q.description && <Copy>{q.description}</Copy>}
        {!!q.due && <Copy>{q.due}</Copy>}
        {!!q.saved_id && <Copy>{placeName(data, q.saved_id)}</Copy>}
        <Action title={done ? '완료 취소' : '완료'} disabled={busy || waiting}
          onPress={() => change(q, done ? 'NOT_STARTED' : 'COMPLETED')} />
        {!done && !waiting && <Row>
          <Action secondary title={q.status === 'IN_PROGRESS' ? '건너뛰기' : '시작'} disabled={busy}
            onPress={() => change(q, q.status === 'IN_PROGRESS' ? 'SKIPPED' : 'IN_PROGRESS')} />
          <Action secondary title="편집" onPress={() => edit(q)} />
          <Action secondary title="삭제" disabled={busy} onPress={() => Alert.alert('퀘스트 삭제', q.name, [
            { text: '취소' }, { text: '삭제', style: 'destructive', onPress: () => void act('quest_delete', { id: q.id, revision: q.revision }) },
          ])} />
        </Row>}
      </Card>;
    })}
  </>;
}

function Editor({ current, state, close }: { current: Quest | null; state: Ready; close: () => void }) {
  const [name, setName] = useState(current?.name ?? '');
  const [description, describe] = useState(current?.description ?? '');
  const [kind, choose] = useState<Quest['kind']>(current?.kind ?? 'MAIN');
  const [day, setDay] = useState(current?.due ?? '');
  const [reward, setReward] = useState(String(current?.reward ?? 100));
  const [priority, setPriority] = useState(current?.priority ?? 3);
  const [place, setPlace] = useState(current?.saved_id ?? null);
  const valid = name.trim() && Number.isInteger(+reward) && +reward > 0 && +reward <= 10000 &&
    (!day || (validDate(day) && day >= state.trip.start_date && day <= state.trip.end_date));
  return <Card>
    <Field label="퀘스트 이름" value={name} maxLength={80} onChangeText={setName} />
    <Field label="설명" value={description} maxLength={2000} multiline onChangeText={describe} />
    <Row>{(['MAIN', 'SUB', 'HIDDEN'] as const).map(k =>
      <Action key={k} title={kinds[k]} secondary={kind !== k} onPress={() => choose(k)} />)}</Row>
    <Field label="예정일 · YYYY-MM-DD (선택)" value={day} onChangeText={setDay} />
    <Field label="XP · 1~10000" value={reward} keyboardType="number-pad" onChangeText={setReward} />
    <Copy>중요도</Copy>
    <Row>{[1, 2, 3, 4, 5].map(n => <Action key={n} title={String(n)} secondary={priority !== n} onPress={() => setPriority(n)} />)}</Row>
    <Row><Action title="장소 없음" secondary={!!place} onPress={() => setPlace(null)} />
      {state.data.places.map(p => <Action key={p.id} title={placeName(state.data, p.id)}
        secondary={place !== p.id} onPress={() => setPlace(p.id)} />)}</Row>
    <Action title="저장" disabled={state.busy || !valid} onPress={async () => {
      if (await state.act(current ? 'quest_edit' : 'quest_create', {
        id: current?.id, revision: current?.revision, name, description, kind, priority, day: day || null,
        reward: +reward, saved_id: place,
      })) close();
    }} />
    <Action secondary title="취소" onPress={close} />
  </Card>;
}
