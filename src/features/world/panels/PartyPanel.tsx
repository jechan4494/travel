import { useState } from 'react';
import { Pressable, Share, Text } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { inviteLink } from '@/features/trips/invite';
import { answerJoin, useJoinRequests } from '@/features/trips/joins';
import { confirmAction, notify } from '@/lib/dialog';
import { iga } from '@/lib/korean';
import { member, type Avatar } from '@/types/adventure';
import { ago } from '../locations';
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

export function PartyPanel({ sharing, setSharing, gpsOn, setGpsOn }: {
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
      <P soft>둘 다 위치 공유를 켜면 서로의 실제 위치가 지도에서 움직여요. 앱을 닫아도 보이도록 마지막 위치 1곳만 저장되고(기록은 남지 않아요), 공유를 끄면 바로 지워져요. 오래된 위치는 흐리게 보여요.</P>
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
    <P soft>링크를 보내면 상대가 열어서 가입하거나 로그인한 뒤 참여 요청을 보내요. 여기서 상대 이메일을 확인하고 승인하면 이 여행에 들어와요. 링크는 24시간 동안 쓸 수 있고, 새로 만들면 이전 링크는 사라져요.</P>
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

/** Owner only: people asking to join, each with approve and decline. Nothing when there are none. */
export function JoinRequests() {
  const game = useGame();
  const client = useQueryClient();
  const ready = game.ready;
  const owner = !!ready && ready.trip.owner_id === game.me;
  const requests = useJoinRequests(ready?.trip.id, owner, (ready?.data.members.length ?? 0) < 2);
  const [busy, setBusy] = useState(false);
  if (!ready || !owner || !requests.data?.length) return null;
  const trip = ready.trip;
  async function answer(user: string, accept: boolean) {
    setBusy(true);
    try {
      await answerJoin(client, game.me, trip.id, user, accept);
      game.toast(accept ? '승인했어요. 이제 같은 여행이에요!' : '요청을 거절했어요');
    } catch { notify('처리하지 못했어요', '이미 처리된 요청이거나 연결이 끊겼어요. 잠시 후 다시 확인해 주세요.'); }
    finally { setBusy(false); }
  }
  return <Card tone="butter">
    <P bold>참여 요청 {requests.data.length}건</P>
    <P soft>아는 사람인지 이메일을 확인하고 승인해요. 승인하면 이 여행의 지도, 퀘스트, 기록을 함께 써요.</P>
    {requests.data.map(r => <Card key={r.user_id}>
      {!!r.name && <P bold>{r.name}</P>}
      <Text selectable style={{ color: g.ink, fontSize: 16, fontWeight: '800' }}>{r.email ?? '이메일 없음'}</Text>
      <Row>
        <Btn grow small tone="pink" icon="check" label="승인" disabled={busy} onPress={() => void answer(r.user_id, true)} />
        <Btn grow small tone="plain" label="거절" disabled={busy}
          onPress={() => confirmAction('요청을 거절할까요?', `${r.email ?? '이 사람'}은 이 여행에 들어오지 못해요.`,
            () => void answer(r.user_id, false), '거절')} />
      </Row>
    </Card>)}
  </Card>;
}

/** "지금 같이 있어요 / 따로 있어요". Apart asks both of us to share our location. Only with a partner. */
export function WhereCard() {
  const game = useGame();
  const ready = game.ready;
  if (!ready || ready.data.members.length < 2) return null;
  const others = ready.data.members.filter(m => m.user_id !== game.me);
  const name = others.map(m => member(ready.data, m.user_id)).join(', ');
  const seeing = others.some(m => game.partners.includes(m.user_id));
  const status = game.where === 'together' ? `${name}도 내 옆에서 같이 움직여요. 내 위치만 켜도 돼요.`
    : game.where === 'apart' ? seeing ? `${name}의 실제 위치를 받고 있어요.`
      : game.sharing ? `내 위치는 공유 중이에요. ${iga(name)} 동의하면 실제 위치가 보여요.` : '따로 있어요. 위치 공유를 켜면 서로 보여요.'
    : `지금 둘이 같이 있나요? 고르면 지도에 ${iga(name)} 어디 보일지 정해져요.`;
  return <Card tone={game.where ? undefined : 'pink'}>
    <P bold>지금 우리는</P>
    <Row>
      <Btn grow small tone={game.where === 'together' ? 'mint' : 'plain'} icon="heart" label="같이 있어요"
        onPress={() => game.chooseWhere('together')} />
      <Btn grow small tone={game.where === 'apart' ? 'pink' : 'plain'} icon="pin" label="따로 있어요"
        onPress={() => game.chooseWhere('apart')} />
    </Row>
    <P soft>{status}</P>
    {game.where === 'apart' && game.spots.map(spot => <Row key={spot.user_id}>
      <P soft>📍 {member(ready.data, spot.user_id)}의 마지막 위치 · {ago(spot.at)}</P>
      <Btn small tone="plain" icon="locate" label="위치 보기" onPress={() => game.focus([spot.lng, spot.lat], 13)} />
    </Row>)}
    {game.where === 'apart' && !game.sharing && <Btn small tone="pink" label="위치 공유 동의하고 켜기" onPress={() => game.chooseWhere('apart')} />}
  </Card>;
}
