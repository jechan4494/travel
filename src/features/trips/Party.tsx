import { useState } from 'react';
import { Alert, Text } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { Card, Copy, Row } from '@/components/Adventure';
import { Action, Field } from '@/components/Controls';
import { api } from '@/services/api';
import { useSelection } from '@/stores/selection';
import { useColors } from '@/stores/appearance';
import { member } from '@/types/adventure';
import type { Adventure } from './useAdventure';

export function Party({ state }: { state: Adventure }) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [joining, setJoining] = useState(false);
  const client = useQueryClient();
  const select = useSelection(s => s.select);
  async function join() {
    setJoining(true);
    try {
      const trip = await api<string>('/join', { method: 'POST', body: { code: code.trim() } });
      select(state.id, trip);
      await client.invalidateQueries({ queryKey: ['trips', state.id] });
      setCode('');
    } catch { Alert.alert('참여 실패', '연결과 코드 유효기간, 기존 참여 여부를 확인하세요.'); }
    finally { setJoining(false); }
  }
  return <>
    <Action secondary title={open ? '공동 여행 닫기' : '초대 코드로 참여 · 멤버 관리'} onPress={() => setOpen(!open)} />
    {open && <Card>
      <Field label="초대 코드" value={code} onChangeText={s => setCode(s.trim())} maxLength={20} />
      <Action title="참여" disabled={joining || !/^[a-f0-9]{20}$/i.test(code)} onPress={join} />
      <Members key={state.trip?.id} state={state} />
    </Card>}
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
        Alert.alert('멤버를 제외할까요?', '이 여행에 대한 접근이 중지됩니다.', [
          { text: '취소' }, { text: '제외', style: 'destructive', onPress: () => void act('remove_member', { id: m.user_id }) },
        ])} />}
    </Row>)}
    <Field label="내 여행 별명" maxLength={40} value={name} onChangeText={setName} />
    <Action title="별명 저장" secondary disabled={busy || !name.trim()} onPress={() => act('nickname', { name })} />
    {owner && <>
      <Field label={'체크인 거리 · 현재 ' + data.radius + 'm (20~500)'} keyboardType="number-pad" value={radius} onChangeText={setRadius} />
      <Action title="거리 설정" disabled={busy || !Number.isInteger(+radius) || +radius < 20 || +radius > 500}
        onPress={() => act('options', { radius: +radius })} />
      <Copy>새 코드를 발급하면 이전 코드는 만료됩니다. 24시간 동안 한 번만 사용할 수 있어요.</Copy>
      <Action title="초대 코드 발급" disabled={busy} onPress={async () => setCode((await act('invite'))?.code ?? '')} />
      {!!code && <Text selectable style={{ color: c.ink, fontSize: 18 }}>{code}</Text>}
    </>}
  </>;
}
