import { useState } from 'react';
import { Pressable, Share, Text } from 'react-native';
import { inviteLink } from '@/features/trips/invite';
import type { Avatar } from '@/types/adventure';
import { accents, avatarOf, models } from '../characters';
import { useGame } from '../game';
import { Btn, Card, Chip, Input, P, Row, g } from '../ui';

/** Share sheet on phones; copy to the clipboard where the browser has no share sheet. */
async function sendInvite(trip: string, link: string) {
  const message = `「${trip}」 여행에 같이 가자! 링크를 열고 가입하거나 로그인하면 바로 들어와요.\n${link}`;
  try {
    await Share.share({ message, url: link });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') return; // closed the share sheet
    try { await navigator.clipboard?.writeText(link); alert('초대 링크를 복사했어요. 카톡이나 문자에 붙여 넣어 보내 주세요.'); }
    catch { /* The link stays on screen to copy by hand. */ }
  }
}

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
  if (!ready) return <P soft>여행을 선택하면 파티를 꾸릴 수 있어요.</P>;
  const { trip, busy, act } = ready;
  const owner = trip.owner_id === game.me;
  return <>
    <Card>
      <P bold>내 캐릭터</P>
      <P soft>지도에서 내가 움직일 캐릭터와 이름표 색을 골라요.</P>
      <Row>{models.map(m => <Chip key={m.id} label={m.label} active={look.model === m.id} onPress={() => setLook({ ...look, model: m.id })} />)}</Row>
      <Swatches label="이름표" colors={accents} value={look.accent} onChange={accent => setLook({ ...look, accent })} />
      <Btn tone="pink" label="캐릭터 저장" disabled={busy} onPress={async () => {
        if (await act('avatar', { avatar: look })) game.toast('새 모습으로 바뀌었어요');
      }} />
      <Input label="여행 별명" value={nickname} maxLength={40} onChangeText={setNickname} />
      <Btn small tone="plain" label="별명 저장" disabled={busy || !nickname.trim()} onPress={() => act('nickname', { name: nickname })} />
    </Card>

    <Card>
      <P bold>위치</P>
      <P soft>실시간 GPS를 켜면 내 캐릭터가 실제 위치를 따라 움직여요. 목적지 이동 연출과는 따로 동작해요.</P>
      <Btn small tone={gpsOn ? 'mint' : 'plain'} label={gpsOn ? '실시간 GPS 끄기' : '실시간 GPS 켜기'} onPress={() => setGpsOn(!gpsOn)} />
      <P soft>평소엔 한 사람만 위치를 켜도 돼요. 공유하지 않는 사람의 캐릭터는 위치를 켠 사람 옆에서 같이 걸어요.</P>
      <P soft>따로 다닐 때는 둘 다 위치 공유를 켜면 각자 실제 위치가 보여요. 위치는 서버에 저장되지 않고, 끄면 바로 멈춰요. 공유가 2분 넘게 끊기면 마지막 위치에 흐리게 남아요.</P>
      <Btn small tone={sharing ? 'pink' : 'plain'} label={sharing ? '위치 공유 중지' : '위치 공유 동의하고 켜기'}
        onPress={() => setSharing(!sharing)} />
      {sharing && !gpsOn && <P soft>공유하려면 실시간 GPS도 켜 주세요.</P>}
    </Card>

    {owner && ready.data.members.length > 1 && <InviteCard />}
  </>;
}

/** Owner only: make a one-time link and send it through the phone's share sheet. */
export function InviteCard({ lead }: { lead?: boolean }) {
  const game = useGame();
  const [code, setCode] = useState('');
  const ready = game.ready;
  if (!ready || ready.trip.owner_id !== game.me) return null;
  const { trip, busy, act } = ready;
  return <Card tone={lead ? 'pink' : undefined}>
    <P bold>{lead ? '여자친구·남자친구를 초대해요' : '파트너 초대'}</P>
    <P soft>링크를 보내면 상대가 열어서 가입하거나 로그인하는 순간 이 여행에 들어와요. 링크는 24시간 동안 한 번만 쓸 수 있고, 새로 만들면 이전 링크는 사라져요.</P>
    <Btn tone={lead ? 'pink' : 'butter'} small={!lead} icon="share" label={code ? '새 초대 링크 만들기' : '초대 링크 만들기'} disabled={busy}
      onPress={async () => {
        const next = (await act('invite'))?.code ?? '';
        setCode(next);
        if (next) await sendInvite(trip.name, inviteLink(next));
      }} />
    {!!code && <>
      <Text selectable style={{ color: g.ink, fontSize: 14, fontWeight: '700' }}>{inviteLink(code)}</Text>
      <Btn small tone="plain" icon="share" label="링크 다시 보내기" onPress={() => void sendInvite(trip.name, inviteLink(code))} />
      <P soft>앱에서 직접 넣을 코드: {code}</P>
    </>}
  </Card>;
}
