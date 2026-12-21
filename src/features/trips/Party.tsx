import { useState } from 'react';
import { Text } from 'react-native';
import { confirmAction, notify } from '@/lib/dialog';
import { useQueryClient } from '@tanstack/react-query';
import { Card, Copy, Row } from '@/components/Adventure';
import { Action, Field } from '@/components/Controls';
import { codeFrom, inviteProblem, requestJoin, useMyRequests } from './joins';
import { useSelection } from '@/stores/selection';
import { useColors } from '@/stores/appearance';
import { member } from '@/types/adventure';
import type { Adventure } from './useAdventure';

/** Join someone's trip from a pasted link or code; shows requests still waiting for the owner. */
export function JoinBox({ user }: { user: string }) {
  const c = useColors();
  const [text, setText] = useState('');
  const [joining, setJoining] = useState(false);
  const client = useQueryClient();
  const select = useSelection(s => s.select);
  const waiting = useMyRequests().data ?? [];
  const code = codeFrom(text);
  async function join() {
    if (!code) return;
    setJoining(true);
    try {
      await requestJoin(code, user, client, select);
      setText('');
    } catch (error) {
      const [title, body] = inviteProblem(error);
      notify(title!, body);
    } finally { setJoining(false); }
  }
  return <Card>
    {waiting.map(r => <Text key={r.trip_id} style={{ color: c.accent, fontWeight: '800' }}>
      ⏳ 「{r.name}」 참여 승인을 기다리는 중이에요. 승인되면 바로 열려요.</Text>)}
    <Copy title>초대받았나요?</Copy>
    <Copy>파트너가 보낸 초대 링크나 코드를 붙여 넣으면 참여 요청이 가요. 상대가 승인하면 같은 여행에 들어가요. 요청하면 상대에게 내 이메일이 보여요.</Copy>
    <Field label="초대 링크 또는 코드" value={text} onChangeText={setText} />
    <Action title="참여 요청 보내기" disabled={joining || !code} onPress={join} />
  </Card>;
}

export function Party({ state }: { state: Adventure }) {
  const [open, setOpen] = useState(false);
  return <>
    <Action secondary title={open ? '멤버 관리 닫기' : '멤버 관리 · 초대 코드'} onPress={() => setOpen(!open)} />
    {open && <Card><Members key={state.trip?.id} state={state} /></Card>}
  </>;
}

function Members({ state: { id, trip, data, busy, act } }: { state: Adventure }) {
  const c = useColors();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [radius, setRadius] = useState('');
  if (!trip || !data) return null;
  const owner = trip.owner_id === id;
  return <>
    <Copy title>{trip.name} · {data.members.length}명</Copy>
    {data.members.map(m => <Row key={m.user_id}>
      <Copy>{member(data, m.user_id)} {m.user_id === id && '· 나'} {m.user_id === trip.owner_id && '· 소유자'}</Copy>
      {owner && m.user_id !== id && <Action secondary title="제외" disabled={busy} onPress={() =>
        confirmAction('멤버를 제외할까요?', '이 여행에 대한 접근이 중지됩니다.',
          () => void act('remove_member', { id: m.user_id }), '제외')} />}
    </Row>)}
    <Field label="내 여행 별명" maxLength={40} value={name} onChangeText={setName} />
    <Action title="별명 저장" secondary disabled={busy || !name.trim()} onPress={() => act('nickname', { name })} />
    {owner && <>
      <Field label={'체크인 거리 · 현재 ' + data.radius + 'm (20~500)'} keyboardType="number-pad" value={radius} onChangeText={setRadius} />
      <Action title="거리 설정" disabled={busy || !Number.isInteger(+radius) || +radius < 20 || +radius > 500}
        onPress={() => act('options', { radius: +radius })} />
      <Copy>새 코드를 발급하면 이전 코드는 만료됩니다. 24시간 동안 쓸 수 있고, 상대가 참여 요청을 보내면 내가 승인해야 들어와요.</Copy>
      <Action title="초대 코드 발급" disabled={busy} onPress={async () => setCode((await act('invite'))?.code ?? '')} />
      {!!code && <Text selectable style={{ color: c.ink, fontSize: 18 }}>{code}</Text>}
    </>}
  </>;
}
