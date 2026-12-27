import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Linking, Platform, Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { anchor } from '@/features/tutorial/anchors';
import { uploadPhoto } from '@/features/collection/Photos';
import { backgroundConfig, stopBackground } from '../background';
import { useSignedUrl } from '@/features/social/images';
import { inviteLink } from '@/features/trips/invite';
import { answerJoin, useJoinRequests } from '@/features/trips/joins';
import { phaseLabels } from '@/features/trips/model';
import { Face } from '@/features/social/Friends';
import { leaveTrip, locationPrefs, setTripStatus, socialProblem, tripCodes, useFriends, useSocial } from '@/features/social/api';
import { CodeCard, codeLink, copy, shareText } from '@/features/social/Share';
import { confirmAction, notify } from '@/lib/dialog';
import { iga } from '@/lib/korean';
import { useSelection } from '@/stores/selection';
import { color, radius, spacing, type } from '@/theme/tokens';
import { member } from '@/types/adventure';
import { ago } from '../locations';
import { avatarOf } from '../characters';
import { useGame } from '../game';
import { Btn, Card, Chip, Input, P, Row, g } from '../ui';

/** Trip header: status, dates, description and the owner's start / end controls. Members may leave. */
export function TripHeader() {
  const game = useGame();
  const client = useQueryClient();
  const select = useSelection(s => s.select);
  const [busy, setBusy] = useState(false);
  const [covering, setCovering] = useState(false);
  const ready = game.ready;
  if (!ready) return null;
  const { trip, data } = ready;
  const owner = trip.owner_id === game.me;
  const phase = (data.trip?.phase ?? game.phase) as keyof typeof phaseLabels;
  async function status(next: 'PLANNING' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED') {
    setBusy(true);
    try {
      await setTripStatus(trip.id, next);
      if (next !== 'ACTIVE' && backgroundConfig()?.trip === trip.id) await stopBackground();
      await Promise.all([ready!.query.refetch(), client.invalidateQueries({ queryKey: ['trips', game.me] })]);
      game.toast(next === 'ACTIVE' ? '여행을 시작했어요! 위치 공유를 켤 수 있어요' : next === 'PLANNING' ? '계획 중으로 돌렸어요'
        : '여행을 마쳤어요. 모두의 위치 공유가 멈췄어요');
    } catch (error) { notify('바꾸지 못했어요', socialProblem(error)); }
    finally { setBusy(false); }
  }
  return <Card tone="butter">
    <Row style={{ flexWrap: 'nowrap' }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: color.text, ...type.title }}>{trip.name}</Text>
        <Text style={{ color: color.muted, ...type.caption }}>{trip.country} {trip.city} · {trip.start_date} – {trip.end_date}</Text>
      </View>
      <View style={{ backgroundColor: phase === 'ACTIVE' ? color.secondary : color.surface, borderRadius: radius.pill, paddingHorizontal: 10,
        paddingVertical: 4 }}><Text style={{ fontWeight: '900', color: color.text, fontSize: 12 }}>{phaseLabels[phase]}</Text></View>
    </Row>
    {!!(data.trip?.cover_path ?? trip.cover_path) && <TripCover path={(data.trip?.cover_path ?? trip.cover_path)!} />}
    {!!data.trip?.description && <P soft>{data.trip.description}</P>}
    {owner ? <Row>
      {phase === 'PLANNING' && <Btn small tone="mint" icon="play" label="여행 시작" disabled={busy} onPress={() => confirmAction('여행을 시작할까요?',
        '시작하면 동의한 메이트끼리 실시간 위치를 공유할 수 있어요. 시작일이 되면 자동으로 시작돼요.', () => void status('ACTIVE'), '시작')} />}
      {phase === 'ACTIVE' && <Btn small tone="plain" icon="flag" label="여행 종료" disabled={busy} onPress={() => confirmAction('여행을 끝낼까요?',
        '모든 참여자의 위치 공유가 즉시 멈추고 저장된 마지막 위치도 지워져요. 기록과 사진은 그대로 남아요.', () => void status('COMPLETED'), '종료')} />}
      {(phase === 'PLANNING' || phase === 'ACTIVE') && <Btn small tone="plain" label="여행 취소" disabled={busy}
        onPress={() => confirmAction('여행을 취소할까요?', '초대와 초대 코드가 모두 멈추고 위치 공유도 꺼져요.', () => void status('CANCELLED'), '취소')} />}
      {(phase === 'COMPLETED' || phase === 'CANCELLED') && <Btn small tone="plain" label="다시 계획하기" disabled={busy}
        onPress={() => void status('PLANNING')} />}
      <Btn small tone="plain" icon="edit" label="여행 정보 수정" onPress={() => router.push({ pathname: '/trip/edit', params: { trip: trip.id } })} />
      <Btn small tone="plain" icon="camera" label={covering ? '올리는 중…' : (data.trip?.cover_path ?? trip.cover_path) ? '커버 변경' : '커버 사진'}
        disabled={covering || ready.busy} onPress={() => void (async () => {
          setCovering(true);
          try { if (await uploadPhoto(ready, { cover: true })) { await client.invalidateQueries({ queryKey: ['trips', game.me] }); game.toast('커버 사진을 바꿨어요'); } }
          finally { setCovering(false); }
        })()} />
      {!!(data.trip?.cover_path ?? trip.cover_path) && <Btn small tone="plain" icon="trash" label="커버 삭제" disabled={ready.busy}
        onPress={() => confirmAction('커버 사진을 뺄까요?', '사진은 여행 앨범에 그대로 남아요.', () => void ready.act('cover_clear', {})
          .then(done => done && client.invalidateQueries({ queryKey: ['trips', game.me] })), '빼기')} />}
    </Row> : <Row>
      <Btn small tone="plain" icon="door" label="여행 나가기" onPress={() => confirmAction('이 여행에서 나갈까요?',
        '나가면 바로 이 여행의 지도, 위치, 알림을 볼 수 없고 내 마지막 위치도 지워져요. 다시 들어오려면 초대를 받아야 해요.', () => void (async () => {
          try {
            await leaveTrip(trip.id);
            if (backgroundConfig()?.trip === trip.id) await stopBackground();
            select(game.me, '');
            await client.invalidateQueries({ queryKey: ['trips', game.me] });
            router.push('/trips');
          } catch (error) { notify('나가지 못했어요', socialProblem(error)); }
        })(), '나가기')} />
    </Row>}
  </Card>;
}

/** Everyone on the trip: character, name, role, whether they share their location now. */
export function Members() {
  const game = useGame();
  const ready = game.ready;
  if (!ready) return null;
  const { data, trip } = ready;
  return <Card>
    <P bold>함께하는 사람 {data.members.length}명</P>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
      {data.members.map(m => {
        const look = avatarOf(m);
        const live = game.partners.includes(m.user_id) || (m.user_id === game.me && game.sharing);
        return <Pressable key={m.user_id} accessibilityRole="button"
          accessibilityLabel={member(data, m.user_id) + (live ? ', 위치 공유 중' : '')}
          onPress={() => game.open({ type: 'person', id: m.user_id }, 'half')} style={{ alignItems: 'center', width: 70, gap: 2 }}>
          <View>
            <Face person={{ look: look.look, photo: m.photo }} size={52} />
            {/* Sharing their location: a small live dot on the face instead of a line of text. */}
            {live && <View style={{ position: 'absolute', right: 1, bottom: 1, width: 14, height: 14, borderRadius: 7,
              backgroundColor: '#3CC48A', borderWidth: 2.5, borderColor: color.surface }} />}
          </View>
          <Text numberOfLines={1} style={{ color: color.text, fontWeight: '700', fontSize: 12 }}>
            {m.user_id === game.me ? '나' : member(data, m.user_id)}</Text>
          <Text numberOfLines={1} style={{ color: color.muted, fontSize: 11, fontWeight: '600' }}>
            {m.user_id === trip.owner_id ? '여행장' : '멤버'}</Text>
        </Pressable>;
      })}
    </View>
  </Card>;
}

/** My location on this trip: consent, temporary hiding, GPS. Phase-aware; never on while planning. */
export function LocationCard({ sharing, setSharing, gpsOn, setGpsOn }: {
  sharing: boolean; setSharing: (on: boolean) => void; gpsOn: boolean; setGpsOn: (on: boolean) => void; partners: string[];
}) {
  const game = useGame();
  const ready = game.ready;
  if (!ready) return null;
  const me = ready.data.me;
  // The server already folds hiding into `sharing`; consent without sharing during an ACTIVE trip means hidden.
  const hidden = !!me?.hidden_until && !!me.consent && !sharing;
  return <Card tone={game.phase === 'ACTIVE' && !sharing ? 'pink' : undefined}>
    <P bold>내 위치</P>
    {game.phase === 'PLANNING' && <P soft>계획 중에는 위치 없이 함께 준비해요. 여행이 시작되면 동의한 사람끼리만 위치가 보여요.</P>}
    {(game.phase === 'COMPLETED' || game.phase === 'CANCELLED') && <P soft>끝난 여행이라 위치를 공유하지 않아요.</P>}
    {game.phase === 'ACTIVE' && <>
      <P soft>{sharing ? '이 여행의 메이트에게만 내 캐릭터가 실제 위치에 보여요. 다른 여행과 친구에게는 보이지 않아요.'
        : hidden ? `잠시 숨기는 중이에요 (${new Date(me!.hidden_until!).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}까지).`
        : '공유를 켜면 메이트들의 지도에서 내 캐릭터가 실제로 움직여요. 마지막 위치 1곳만 저장되고 끄면 바로 지워져요.'}</P>
      <Row>
        <Btn small tone={sharing ? 'plain' : 'pink'} icon="locate" label={sharing ? '위치 공유 끄기' : me?.consent ? '다시 공유하기' : '동의하고 공유 켜기'}
          onPress={() => setSharing(!sharing)} />
        {sharing && <Btn small tone="plain" icon="eyeOff" label="30분 숨기기" onPress={() => game.hide(30)} />}
        {hidden && <Btn small tone="plain" label="숨기기 해제" onPress={() => game.hide(0)} />}
      </Row>
      <Sending />
      {sharing && !gpsOn && <Btn small tone="mint" label="내 위치(GPS) 켜기" onPress={() => setGpsOn(true)} />}
      {me?.consent && <Btn small tone={me.record_route ? 'mint' : 'plain'} icon="route"
        label={me.record_route ? '이동 경로 기록 중 (끄기)' : '이동 경로도 기록하기'}
        onPress={() => void locationPrefs(ready.trip.id, { record_route: !me.record_route })
          .then(() => ready.query.refetch()).then(() => game.toast(me.record_route ? '경로 기록을 껐어요' : '이 여행 동안 내 이동 경로를 기록해요'))
          .catch(error => notify('바꾸지 못했어요', socialProblem(error)))} />}
    </>}
    <P soft>{gpsOn ? '내 지도에서 GPS를 따라 움직이는 중이에요.' : 'GPS를 켜면 내 지도에서 내 캐릭터가 실제 위치를 따라가요.'}</P>
    <Btn small tone={gpsOn ? 'mint' : 'plain'} label={gpsOn ? 'GPS 끄기' : 'GPS 켜기'} onPress={() => setGpsOn(!gpsOn)} />
    {game.phase === 'ACTIVE' && <BackgroundCard />}
  </Card>;
}

/** Whether my position is going out right now, in one line. */
function Sending() {
  const { sharing, sending } = useGame();
  return <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
    <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: sending ? color.primary : color.lineStrong }} />
    <P bold>{sending ? '메이트에게 보내는 중' : sharing ? '공유는 켜졌지만 보내지 않는 중' : '공유 꺼짐'}</P>
  </View>;
}

/** Every mate: live now, last seen when, or not sharing. The time is always said, so an old position never passes for a live one. */
function Mates() {
  const game = useGame();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 10_000); return () => clearInterval(timer); }, []);
  const data = game.ready!.data;
  return <>{data.members.filter(m => m.user_id !== game.me).map(m => {
    const heard = game.partners.includes(m.user_id) ? game.heardAt(m.user_id) : null;
    const spot = game.spots.find(s => s.user_id === m.user_id);
    const actor = game.stage.get(m.user_id);
    const point = heard ? actor?.target ?? actor?.point : spot ? [spot.lng, spot.lat] as [number, number] : null;
    const seconds = heard ? Math.max(0, Math.round((now - heard) / 1000)) : 0;
    return <Row key={m.user_id}>
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: heard ? color.primary : color.lineStrong }} />
      <P soft>{member(data, m.user_id)} · {heard ? `실시간 (${seconds < 5 ? '방금' : seconds < 60 ? seconds + '초 전' : Math.floor(seconds / 60) + '분 전'})`
        : spot ? `마지막 위치 · ${ago(spot.at, now)}` : game.where === 'together' ? '같이 있어요' : '위치를 공유하지 않아요'}</P>
      {point && <Btn small tone="plain" icon="locate" label="위치 보기" onPress={() => game.focus(point, 15)} />}
    </Row>;
  })}</>;
}

/** Owner: invite friends, make a trip code (link and QR) with expiry and use limit, or disable it. */
export function InviteCard({ lead }: { lead?: boolean }) {
  const game = useGame();
  const friends = useFriends();
  const social = useSocial();
  const ready = game.ready;
  const owner = !!ready && ready.trip.owner_id === game.me;
  const code = useQuery({ queryKey: ['trip-code', ready?.trip.id], enabled: owner && !!ready,
    queryFn: () => tripCodes.status(ready!.trip.id), retry: false });
  const [picked, setPicked] = useState<string[]>([]);
  const [made, setMade] = useState<string | null>(null);
  const [hours, setHours] = useState(72);
  const [approval, setApproval] = useState(true);
  const [busy, setBusy] = useState(false);
  const [legacy, setLegacy] = useState('');
  if (!ready || !owner) return null;
  const { trip, data } = ready;
  const closed = game.phase === 'COMPLETED' || game.phase === 'CANCELLED';
  const candidates = (friends.data ?? []).filter(f => !data.members.some(m => m.user_id === f.card.user_id));
  async function invite() {
    setBusy(true);
    try {
      const { invited } = await social.invite(trip.id, picked);
      setPicked([]);
      notify('초대를 보냈어요', `${invited}명에게 알림이 갔어요. 수락하면 바로 지도에 나타나요.`);
    } catch (error) { notify('초대하지 못했어요', socialProblem(error)); }
    finally { setBusy(false); }
  }
  async function make() {
    setBusy(true);
    try {
      const result = await tripCodes.make(trip.id, hours, 10, approval);
      setMade(result.code);
      void code.refetch();
    } catch (error) {
      // Before 202612240001 there are no trip codes: fall back to the one-time link.
      const next = (await ready!.act('invite'))?.code ?? '';
      if (next) setLegacy(next); else notify('코드를 만들지 못했어요', socialProblem(error));
    } finally { setBusy(false); }
  }
  const link = made ? codeLink('code', made) : legacy ? inviteLink(legacy) : '';
  return <Card tone={lead ? 'pink' : undefined}>
    <P bold>{lead ? '함께 갈 사람을 초대해요' : '초대하기'}</P>
    {closed && <P soft>끝났거나 취소된 여행에는 초대할 수 없어요.</P>}
    {!closed && <>
      {candidates.length > 0 && <>
        <P soft>친구 목록에서 고르면 바로 초대 알림이 가요.</P>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {candidates.map(f => {
            const on = picked.includes(f.card.user_id);
            return <Pressable key={f.card.user_id} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
              accessibilityLabel={f.card.nickname} onPress={() => setPicked(p => on ? p.filter(x => x !== f.card.user_id) : [...p, f.card.user_id])}
              style={{ alignItems: 'center', width: 70, padding: 4, borderRadius: radius.md, borderWidth: on ? 2.5 : 1,
                borderColor: on ? color.primary : color.line, backgroundColor: color.surface }}>
              <Face person={f.card} size={40} />
              <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: '800', color: color.text }}>{f.card.nickname}</Text>
            </Pressable>;
          })}
        </View>
        <Btn small tone="pink" icon="addUser" label={`${picked.length}명 초대하기`} disabled={busy || !picked.length} onPress={() => void invite()} />
      </>}
      {!candidates.length && <P soft>친구 탭에서 친구를 추가하면 여기서 바로 초대할 수 있어요. 친구가 아니어도 아래 초대 코드로 부를 수 있어요.</P>}

      <P bold>초대 코드 · 링크 · QR</P>
      {code.data && !made && <View ref={anchor('sheet:invite')} collapsable={false}><P soft>사용 중인 코드: {code.data.prefix}-****** · {code.data.uses}/{code.data.max_uses}회 사용 ·
        {' '}{new Date(code.data.expires_at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })} 만료
        {'\n'}보안을 위해 코드 원문은 만들 때만 보여요. 다시 보내려면 새로 만들어 주세요.</P></View>}
      <Row>
        {[24, 72, 168].map(h => <Chip key={h} label={h === 168 ? '7일' : h / 24 + '일'} active={hours === h} onPress={() => setHours(h)} />)}
        <Chip label={approval ? '승인 후 참여' : '바로 참여'} active={!approval} icon={approval ? 'hold' : 'check'} onPress={() => setApproval(!approval)} />
      </Row>
      <View ref={anchor('sheet:invite-code')} collapsable={false}><Btn small tone="butter" icon="qr" label={made || code.data ? '새 코드 만들기 (이전 코드 중지)' : '초대 코드 만들기'} disabled={busy} onPress={() => void make()} /></View>
      {!!(made || legacy) && <View ref={anchor('sheet:invite')} collapsable={false} style={{ gap: spacing.sm }}>
        {made ? <CodeCard code={made} link={link} hint={`${hours === 168 ? 7 : hours / 24}일 동안 최대 10명 · ${approval ? '내가 승인해야 들어와요' : '열면 바로 들어와요'}`} />
          : <Text selectable style={{ color: g.ink, fontSize: 14, fontWeight: '700' }}>{link}</Text>}
        <Row>
          <Btn small tone="plain" icon="share" label="공유하기" onPress={() => void shareText(`「${trip.name}」 여행에 같이 가요! 링크를 열고 참여해 주세요.`, link)} />
          {!!made && <Btn small tone="plain" icon="copy" label="코드 복사" onPress={() => void copy(made, '초대 코드를 복사했어요')} />}
        </Row>
      </View>}
      {(code.data || made) && <Btn small tone="plain" icon="close" label="초대 코드 중지" disabled={busy}
        onPress={() => void tripCodes.disable(trip.id).then(() => { setMade(null); void code.refetch(); game.toast('초대 코드를 껐어요'); })
          .catch(error => notify('끄지 못했어요', socialProblem(error)))} />}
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
    <P soft>아는 사람인지 확인하고 승인해요. 승인하면 이 여행의 지도, 퀘스트, 기록을 함께 써요.</P>
    {requests.data.map(r => <Card key={r.user_id}>
      {!!r.name && <P bold>{r.name}</P>}
      {!!r.email && <Text selectable style={{ color: g.ink, fontSize: 16, fontWeight: '800' }}>{r.email}</Text>}
      <Row>
        <Btn grow small tone="pink" icon="check" label="승인" disabled={busy} onPress={() => void answer(r.user_id, true)} />
        <Btn grow small tone="plain" label="거절" disabled={busy}
          onPress={() => confirmAction('요청을 거절할까요?', `${r.name ?? r.email ?? '이 사람'}은 이 여행에 들어오지 못해요.`,
            () => void answer(r.user_id, false), '거절')} />
      </Row>
    </Card>)}
  </Card>;
}

/** "같이 있어요 / 따로 있어요": together, members who do not share walk beside me; apart, everyone shares. */
export function WhereCard() {
  const game = useGame();
  const ready = game.ready;
  if (!ready || ready.data.members.length < 2 || game.phase !== 'ACTIVE') return null;
  const others = ready.data.members.filter(m => m.user_id !== game.me);
  const name = others.map(m => member(ready.data, m.user_id)).join(', ');
  const seeing = others.some(m => game.partners.includes(m.user_id));
  const status = game.where === 'together' ? `${name}도 내 옆에서 같이 움직여요. 내 위치만 켜도 돼요.`
    : game.where === 'apart' ? seeing ? `${name}의 실제 위치를 받고 있어요.`
      : game.sharing ? `내 위치는 공유 중이에요. ${iga(name)} 동의하면 실제 위치가 보여요.` : '따로 있어요. 위치 공유를 켜면 서로 보여요.'
    : `지금 함께 있나요? 고르면 지도에 ${iga(name)} 어디 보일지 정해져요.`;
  return <Card tone={game.where ? undefined : 'pink'}>
    <P bold>지금 우리는</P>
    <Row>
      <Btn grow small tone={game.where === 'together' ? 'mint' : 'plain'} icon="users" label="같이 있어요"
        onPress={() => game.chooseWhere('together')} />
      <Btn grow small tone={game.where === 'apart' ? 'pink' : 'plain'} icon="pin" label="따로 있어요"
        onPress={() => game.chooseWhere('apart')} />
    </Row>
    <P soft>{status}</P>
    <Mates />
  </Card>;
}

/** Trip nickname (shown instead of my profile nickname on this trip only). */
export function NicknameCard() {
  const game = useGame();
  const self = game.ready?.data.members.find(m => m.user_id === game.me);
  const [nickname, setNickname] = useState(self?.nickname ?? '');
  if (!game.ready) return null;
  const { busy, act } = game.ready;
  return <Card>
    <P bold>이 여행에서 쓸 별명</P>
    <P soft>비워 두면 프로필 닉네임이 보여요. 캐릭터는 마이페이지에서 꾸며요.</P>
    <Input label="여행 별명" value={nickname} maxLength={40} onChangeText={setNickname} />
    <Row>
      <Btn small tone="plain" label="별명 저장" disabled={busy || !nickname.trim()} onPress={() => act('nickname', { name: nickname })} />
      <Btn small tone="plain" icon="shirt" label="캐릭터 꾸미기" onPress={() => router.push('/character')} />
    </Row>
  </Card>;
}

/** The trip's cover photo (private bucket, members only). */
function TripCover({ path }: { path: string }) {
  const url = useSignedUrl('trip-photos', path);
  return <View style={{ borderRadius: radius.lg, overflow: 'hidden', backgroundColor: color.sunken, aspectRatio: 2 }}>
    {url.data && <Image source={{ uri: url.data }} style={{ width: '100%', height: '100%' }} accessibilityLabel="여행 커버 사진" />}
  </View>;
}

/** Background sharing: separate consent, OS permission, battery mode, honest status and iOS limits. */
function BackgroundCard() {
  const game = useGame();
  const me = game.ready?.data.me;
  const bg = game.background;
  if (!me?.consent) return null;
  if (bg && !bg.supported) return <P soft>{Platform.OS === 'web'
    ? '웹에서는 이 화면이 열려 있는 동안만 위치를 보내요. 화면이 꺼져도 공유하려면 iPhone 앱을 써 주세요.'
    : '이 앱(Expo Go)에서는 백그라운드 공유가 안 돼요. 개발 빌드나 설치한 앱에서 켤 수 있어요.'}</P>;
  const on = !!me.background;
  const running = !!bg?.running && bg.config?.trip === game.ready?.trip.id;
  const saver = !!bg?.config?.saver;
  return <View style={{ gap: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderColor: color.line }}>
    <P bold>앱을 닫아도 공유</P>
    <P soft>{on && running ? `켜짐 · ${saver ? '절전 모드(약 60m마다, 대략적인 위치)' : '일반 모드(약 15m마다)'}. 화면을 잠그거나 다른 앱을 써도 계속 보내요.`
      : on && bg?.permission !== 'granted' ? '위치 권한이 “항상”이 아니라서 멈춰 있어요. 설정에서 “항상”을 골라 주세요.'
      : on ? '켜는 중이에요…'
      : '꺼짐 · 앱을 열어 둔 동안만 보내요. 켜면 화면 잠금, 카메라, 카카오톡, 다른 지도 앱을 쓰는 동안에도 보내요.'}</P>
    <Row>
      <Btn small tone={on ? 'plain' : 'mint'} icon="locate" label={on ? '백그라운드 공유 끄기' : '백그라운드 공유 켜기'}
        onPress={() => game.setBackground(!on)} />
      {on && <Btn small tone={saver ? 'mint' : 'plain'} label={saver ? '절전 모드 켜짐' : '절전 모드'} onPress={() => game.setSaver(!saver)} />}
      {on && bg?.permission !== 'granted' && <Btn small tone="pink" label="설정 열기" onPress={() => void Linking.openSettings()} />}
    </Row>
    <P soft>iPhone에서 앱을 위로 밀어 완전히 종료하면 iOS가 위치 전송을 멈춰요. 그때 메이트 지도에는 마지막 위치와 시간이 보여요.</P>
  </View>;
}
