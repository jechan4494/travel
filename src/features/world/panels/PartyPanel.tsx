import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { Avatar } from '@/types/adventure';
import { CharacterSprite } from '../CharacterSprite';
import { accents, avatarOf, models } from '../characters';
import { useGame } from '../game';
import { Btn, Card, Chip, Input, P, Row, font, g } from '../ui';

function Swatches({ colors, value, onChange, label }: { colors: string[]; value: string; onChange: (c: string) => void; label: string }) {
  return <Row>
    <P soft>{label}</P>
    {colors.map(c => <Pressable key={c} accessibilityRole="radio" accessibilityLabel={label + ' ' + c}
      accessibilityState={{ checked: value === c }} onPress={() => onChange(c)}
      style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: c, borderWidth: value === c ? 3 : 1.5,
        borderColor: value === c ? g.ink : g.line }} />)}
  </Row>;
}

export function PartyPanel({ sharing, setSharing, gpsOn, setGpsOn, partners }: {
  sharing: boolean; setSharing: (on: boolean) => void; gpsOn: boolean; setGpsOn: (on: boolean) => void; partners: string[];
}) {
  const game = useGame();
  const ready = game.ready;
  const index = ready ? Math.max(0, ready.data.members.findIndex(m => m.user_id === game.me)) : 0;
  const self = ready?.data.members.find(m => m.user_id === game.me);
  const [look, setLook] = useState<Avatar>(() => avatarOf(self, index));
  const [nickname, setNickname] = useState(self?.nickname ?? '');
  const [code, setCode] = useState('');
  if (!ready) return <P soft>여행을 선택하면 파티를 꾸릴 수 있어요.</P>;
  const { data, trip, busy, act } = ready;
  const owner = trip.owner_id === game.me;
  return <>
    <Row>
      {data.members.map((m, i) => <View key={m.user_id} style={{ alignItems: 'center', width: 86 }}>
        <CharacterSprite who={(m.user_id === game.me ? look : avatarOf(m, i)).model ?? 'boy'}
          action={partners.includes(m.user_id) ? 'walk' : 'idle'} facing={partners.includes(m.user_id) ? 'right' : 'front'} scale={0.62} />
        <Text numberOfLines={1} style={{ color: g.ink, fontFamily: font, fontSize: 13 }}>
          {m.nickname || (m.user_id === game.me ? '나' : '파트너')}</Text>
        <Text style={{ color: g.soft, fontSize: 10 }}>{m.user_id === trip.owner_id ? '👑 대장' : '모험가'}
          {partners.includes(m.user_id) ? ' · 📡' : ''}</Text>
      </View>)}
    </Row>

    <Card tone="lilac">
      <P bold>🎨 내 캐릭터</P>
      <P soft>지도에서 내가 움직일 캐릭터와 이름표 색을 골라요.</P>
      <Row>{models.map(m => <Chip key={m.id} label={m.label} active={look.model === m.id} onPress={() => setLook({ ...look, model: m.id })} />)}</Row>
      <Swatches label="이름표" colors={accents} value={look.accent} onChange={accent => setLook({ ...look, accent })} />
      <Btn tone="lilac" label="캐릭터 저장" disabled={busy} onPress={async () => {
        if (await act('avatar', { avatar: look })) game.toast('🎨 새 모습으로 바뀌었어요');
      }} />
      <Input label="여행 별명" value={nickname} maxLength={40} onChangeText={setNickname} />
      <Btn small tone="plain" label="별명 저장" disabled={busy || !nickname.trim()} onPress={() => act('nickname', { name: nickname })} />
    </Card>

    <Card tone="sky">
      <P bold>📡 위치</P>
      <P soft>실시간 GPS를 켜면 내 캐릭터가 실제 위치를 따라 움직여요. 목적지 이동 연출과는 따로 동작해요.</P>
      <Btn small tone={gpsOn ? 'sky' : 'plain'} label={gpsOn ? '실시간 GPS 끄기' : '실시간 GPS 켜기'} onPress={() => setGpsOn(!gpsOn)} />
      <P soft>위치 공유에 동의하면 GPS가 켜져 있는 동안 파티원 지도에 내 위치가 보여요. 위치는 서버에 저장되지 않고, 끄면 바로 멈춰요.</P>
      <Btn small tone={sharing ? 'pink' : 'plain'} label={sharing ? '위치 공유 중지' : '위치 공유 동의하고 켜기'}
        onPress={() => setSharing(!sharing)} />
      {sharing && !gpsOn && <P soft>공유하려면 실시간 GPS도 켜 주세요.</P>}
    </Card>

    {owner && <Card>
      <P bold>💌 파트너 초대</P>
      <P soft>코드는 24시간 동안 한 번만 쓸 수 있어요. 새로 만들면 이전 코드는 사라져요.</P>
      <Btn small tone="butter" label="초대 코드 만들기" disabled={busy} onPress={async () => setCode((await act('invite'))?.code ?? '')} />
      {!!code && <Text selectable style={{ color: g.ink, fontSize: 20, fontWeight: '900', letterSpacing: 1 }}>{code}</Text>}
    </Card>}
    <Row>
      <Btn small tone="plain" label="🗺️ 여행 바꾸기 · 코드로 참여" onPress={() => router.push('/trips')} />
      <Btn small tone="plain" label="📒 추억 앨범" onPress={() => router.push('/journal')} />
      <Btn small tone="plain" label="🗓 일정" onPress={() => router.push('/itinerary')} />
      <Btn small tone="plain" label="💰 경비" onPress={() => router.push('/expenses')} />
    </Row>
  </>;
}
