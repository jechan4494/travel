import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Image, Linking, Platform, Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { anchor } from '@/features/tutorial/anchors';
import { uploadPhoto } from '@/features/collection/Photos';
import { backgroundConfig, stopBackground } from '../background';
import { useSignedUrl } from '@/features/social/images';
import { inviteLink } from '@/features/trips/invite';
import { answerJoin, useJoinRequests } from '@/features/trips/joins';
import { phaseLabels, tripToday } from '@/features/trips/model';
import { Icon } from '@/components/Icon';
import { Face } from '@/features/social/Friends';
import { leaveTrip, locationPrefs, setTripStatus, socialProblem, tripCodes, useFriends, useSocial } from '@/features/social/api';
import { CodeCard, codeLink, copy, shareText } from '@/features/social/Share';
import { confirmAction, notify } from '@/lib/dialog';
import { iga } from '@/lib/korean';
import { useSelection } from '@/stores/selection';
import { color, radius, spacing, type } from '@/theme/tokens';
import { member } from '@/types/adventure';
import { avatarOf } from '../characters';
import { useGame } from '../game';
import { toneColor, useMates } from '../LocationChip';
import { progressOf } from '../quests';
import { Btn, Card, Chip, Fold, Input, Item, Meter, P, Row, g } from '../ui';

const dday = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86400_000);

/** Trip header: its name, when, how far along we are, and the one control its phase needs. The rest is in TripManage. */
export function TripHeader() {
  const game = useGame();
  const { busy, status } = useTripStatus();
  const ready = game.ready;
  if (!ready) return null;
  const { trip, data } = ready;
  const owner = trip.owner_id === game.me;
  const phase = (data.trip?.phase ?? game.phase) as keyof typeof phaseLabels;
  const today = tripToday(trip);
  const cover = data.trip?.cover_path ?? trip.cover_path;
  const days = dday(trip.start_date, trip.end_date) + 1;
  const now = dday(trip.start_date, today) + 1;
  const when = phase === 'PLANNING' ? now < 1 ? `출발까지 ${1 - now}일` : '오늘 출발해요'
    : phase === 'ACTIVE' ? now >= 1 && now <= days ? `${days}일 중 ${now}일째` : phaseLabels[phase] : phaseLabels[phase];
  const quests = progressOf(data.quests);
  // Ending belongs to the last day; before that it waits in 여행 관리, where nobody presses it by mistake.
  const ending = phase === 'ACTIVE' && today >= trip.end_date;
  return <Card tone="butter">
    {!!cover && <TripCover path={cover} />}
    <View style={{ gap: 2 }}>
      <Text style={{ color: color.accentInk, ...type.label, fontWeight: '800' }}>{when}</Text>
      <Text accessibilityRole="header" style={{ color: color.text, ...type.display }}>{trip.name}</Text>
      <Text style={{ color: color.muted, ...type.label }}>{trip.country} {trip.city} · {trip.start_date.replaceAll('-', '.')} – {trip.end_date.slice(5).replace('-', '.')}</Text>
    </View>
    {!!data.trip?.description && <P soft>{data.trip.description}</P>}
    {phase !== 'PLANNING' && quests.total > 0 && <View accessibilityLabel={`퀘스트 ${quests.total}개 중 ${quests.done}개 완료`} style={{ gap: 6 }}>
      <Text style={{ color: color.text, ...type.label }}>퀘스트 {quests.done}/{quests.total} 완료</Text>
      <View style={{ flexDirection: 'row' }}><Meter value={quests.fraction} color={color.secondary} height={10} /></View></View>}
    {owner && phase === 'PLANNING' && now >= 0 && <Btn tone="pink" icon="play" label="여행 시작" disabled={busy} onPress={() => status('ACTIVE')} />}
    {owner && ending && <Btn tone="pink" icon="flag" label="여행 마치기" disabled={busy} onPress={() => status('COMPLETED')} />}
    {phase === 'COMPLETED' && <Btn tone="pink" icon="memory" label="여행 추억 보기" onPress={() => game.open({ type: 'memories' }, 'full')} />}
  </Card>;
}

/** Starting, ending, cancelling and planning again. What cannot be taken back is asked first, in words of what happens. */
function useTripStatus() {
  const game = useGame();
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const ready = game.ready;
  type Next = 'PLANNING' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
  const run = async (next: Next) => {
    if (!ready) return;
    setBusy(true);
    try {
      await setTripStatus(ready.trip.id, next);
      if (next !== 'ACTIVE' && backgroundConfig()?.trip === ready.trip.id) await stopBackground();
      await Promise.all([ready.query.refetch(), client.invalidateQueries({ queryKey: ['trips', game.me] })]);
      if (next === 'ACTIVE') game.toast('여행을 시작했어요!', { label: '위치 공유', run: () => game.open({ type: 'location' }, 'half') });
      else game.toast(next === 'PLANNING' ? '계획 중으로 돌렸어요' : next === 'CANCELLED' ? '여행을 취소했어요' : '여행을 마쳤어요. 모두의 위치 공유가 멈췄어요');
    } catch (error) { notify('바꾸지 못했어요', socialProblem(error)); }
    finally { setBusy(false); }
  };
  const status = (next: Next) => {
    if (next === 'PLANNING') { void run(next); return; }
    const [title, body, yes] = next === 'ACTIVE' ? ['여행을 시작할까요?', '시작하면 동의한 메이트끼리 실시간 위치를 공유할 수 있어요. 시작일이 되면 자동으로 시작돼요.', '시작']
      : next === 'COMPLETED' ? ['여행을 끝낼까요?', '모든 참여자의 위치 공유가 즉시 멈추고 저장된 마지막 위치도 지워져요. 기록과 사진은 그대로 남아요.', '종료']
        : ['여행을 취소할까요?', '초대와 초대 코드가 모두 멈추고 위치 공유도 꺼져요.', '여행 취소'];
    confirmAction(title!, body!, () => void run(next), yes!);
  };
  return { busy, status };
}

/** Seldom needed and mostly the owner's: kept together, away from the thumb. */
export function TripManage() {
  const game = useGame();
  const client = useQueryClient();
  const select = useSelection(s => s.select);
  const { busy, status } = useTripStatus();
  const [covering, setCovering] = useState(false);
  const ready = game.ready;
  if (!ready) return null;
  const { trip, data } = ready;
  const owner = trip.owner_id === game.me;
  const phase = game.phase;
  const open = phase === 'PLANNING' || phase === 'ACTIVE';
  const cover = data.trip?.cover_path ?? trip.cover_path;
  const upload = async () => {
    setCovering(true);
    try { if (await uploadPhoto(ready, { cover: true })) { await client.invalidateQueries({ queryKey: ['trips', game.me] }); game.toast('커버 사진을 바꿨어요'); } }
    finally { setCovering(false); }
  };
  const leave = async () => {
    try {
      await leaveTrip(trip.id);
      if (backgroundConfig()?.trip === trip.id) await stopBackground();
      select(game.me, '');
      await client.invalidateQueries({ queryKey: ['trips', game.me] });
      router.push('/trips');
    } catch (error) { notify('나가지 못했어요', socialProblem(error)); }
  };
  return <Fold title="여행 관리" hint={owner ? '정보 수정, 커버, 종료' : '여행 바꾸기, 나가기'}>
    {owner && <Item icon="edit" title="여행 정보 수정" hint="이름, 도시, 날짜" onPress={() => router.push({ pathname: '/trip/edit', params: { trip: trip.id } })} />}
    {owner && <Item icon="camera" title={covering ? '올리는 중…' : cover ? '커버 사진 바꾸기' : '커버 사진 넣기'} onPress={() => { if (!covering && !ready.busy) void upload(); }} />}
    {owner && !!cover && <Item icon="trash" title="커버 사진 빼기" hint="사진은 앨범에 그대로 남아요" onPress={() => void ready.act('cover_clear', {})
      .then(done => done && client.invalidateQueries({ queryKey: ['trips', game.me] }))} />}
    <Item icon="map" title="다른 여행 보기" onPress={() => router.push('/trips')} />
    <Item icon="plus" title="새 여행 만들기" onPress={() => router.push('/trip/edit')} />
    {owner && phase === 'PLANNING' && <Item icon="play" title="지금 여행 시작하기" hint="시작일이 되면 자동으로 시작돼요" onPress={() => { if (!busy) status('ACTIVE'); }} />}
    {owner && phase === 'ACTIVE' && <Item icon="flag" title="여행 종료" onPress={() => { if (!busy) status('COMPLETED'); }} />}
    {owner && !open && <Item icon="undo" title="다시 계획하기" onPress={() => { if (!busy) status('PLANNING'); }} />}
    {owner && open && <Item icon="close" title="여행 취소" onPress={() => { if (!busy) status('CANCELLED'); }} />}
    {!owner && <Item icon="door" title="여행 나가기" onPress={() => confirmAction('이 여행에서 나갈까요?',
      '나가면 바로 이 여행의 지도, 위치, 알림을 볼 수 없고 내 마지막 위치도 지워져요. 다시 들어오려면 초대를 받아야 해요.', () => void leave(), '나가기')} />}
  </Fold>;
}

/** Getting ready, all of it at once: what is done, what is next. Every step can be opened again. */
export function PrepList() {
  const game = useGame();
  const { prep } = game;
  if (!prep.length || game.phase !== 'PLANNING' && !game.prepNow) return null;
  const done = prep.filter(p => p.done).length;
  const next = prep.find(p => !p.done);
  return <Card>
    <Row style={{ flexWrap: 'nowrap' }}><View style={{ flex: 1 }}><P bold>{next ? '여행 준비' : '여행 준비 끝!'}</P></View>
      <Text style={{ color: color.primaryInk, ...type.label, fontWeight: '800' }}>{done}/{prep.length}</Text></Row>
    {prep.map(p => <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`${p.title}, ${p.done ? '완료' : '아직'}`} onPress={() => game.prepare(p.id)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 52 }}>
      <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: p.done ? 0 : 2,
        borderColor: p === next ? color.primary : color.lineStrong, backgroundColor: p.done ? color.primary : 'transparent' }}>
        {p.done && <Icon name="check" size={16} color={color.onPrimary} active />}</View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: p.done ? color.muted : color.text, ...type.body, fontWeight: '700' }}>{p.title}</Text>
        <Text style={{ color: color.muted, ...type.caption }}>{p.hint}</Text></View>
      <Text style={{ color: p === next ? color.primaryInk : color.muted, ...type.label, fontWeight: '800' }}>{p.done ? '보기' : '하기'}</Text>
      <Icon name="chevron" size={16} color={color.muted} />
    </Pressable>)}
  </Card>;
}

/** Everyone on the trip with where they are now, said in words and never by a colour alone. */
export function Members() {
  const game = useGame();
  const mates = useMates();
  const ready = game.ready;
  if (!ready) return null;
  const { data, trip } = ready;
  const me = data.members.find(m => m.user_id === game.me);
  const role = (id: string) => id === trip.owner_id ? ' · 여행장' : '';
  const canInvite = trip.owner_id === game.me && (game.phase === 'PLANNING' || game.phase === 'ACTIVE');
  return <Card>
    <Row style={{ flexWrap: 'nowrap' }}><View style={{ flex: 1 }}><P bold>함께하는 사람 {data.members.length}명</P></View>
      {canInvite && data.members.length > 1 && <Btn small tone="mint" icon="addUser" label="초대" onPress={() => game.open({ type: 'invite' }, 'full')} />}</Row>
    {me && <Mate face={<Face person={{ look: avatarOf(me).look, photo: me.photo }} size={44} />} name={'나' + role(me.user_id)}
      tone={game.location.tone === 'on' ? 'live' : 'none'} label={game.location.label} onPress={() => game.open({ type: 'person', id: me.user_id }, 'half')} />}
    {mates.map(m => <Mate key={m.id} face={<Face person={{ look: avatarOf(m.person).look, photo: m.person.photo }} size={44} />} name={m.name + role(m.id)}
      tone={game.phase === 'ACTIVE' ? m.tone : 'none'} label={game.phase === 'ACTIVE' ? m.label : game.phase === 'PLANNING' ? '함께 준비하는 중' : '함께 여행했어요'} onPress={() => game.open({ type: 'person', id: m.id }, 'half')} />)}
  </Card>;
}

function Mate({ face, name, tone, label, onPress, right }: { face?: ReactNode; name: string; tone: 'live' | 'last' | 'none'; label: string; onPress: () => void; right?: ReactNode }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
    <Pressable accessibilityRole="button" accessibilityLabel={`${name}, ${label}`} onPress={onPress}
      style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 52 }}>
      {face}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ color: color.text, ...type.body, fontWeight: '700' }}>{name}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: tone === 'live' ? toneColor.on : tone === 'last' ? toneColor.wait : toneColor.off }} />
          <Text numberOfLines={1} style={{ flexShrink: 1, color: color.muted, ...type.label }}>{label}</Text></View>
      </View>
    </Pressable>
    {right ?? <Icon name="chevron" size={16} color={color.muted} />}
  </View>;
}

/** 메이트와 위치: who is where, and whether they can see me. Opened from the chip on the map. */
export function LocationPanel(props: Parameters<typeof LocationCard>[0]) {
  const game = useGame();
  const mates = useMates();
  if (!game.ready) return null;
  const seen = mates.some(m => m.point);
  return <>
    {!mates.length ? <Card><P bold>아직 혼자예요</P><P soft>메이트를 초대하면 여행 중에 서로의 위치를 볼 수 있어요.</P>
      {game.ready.trip.owner_id === game.me && <Btn tone="mint" icon="addUser" label="메이트 초대하기" onPress={() => game.open({ type: 'invite' }, 'full')} />}</Card>
      : <Card>
        {mates.map(m => <Mate key={m.id} face={<Face person={{ look: avatarOf(m.person).look, photo: m.person.photo }} size={44} />} name={m.name}
          tone={m.tone} label={game.phase === 'ACTIVE' ? m.label : '여행이 시작되면 보여요'} onPress={() => game.open({ type: 'person', id: m.id }, 'half')}
          right={m.point ? <Btn small tone="mint" icon="pin" label="위치 보기" onPress={() => { game.focus(m.point!, 16); game.open({ type: 'home' }, 'peek'); }} /> : undefined} />)}
        {seen && <Btn small tone="plain" icon="users" label="지도에서 모두 보기" onPress={() => { game.focusAll(); game.open({ type: 'home' }, 'peek'); }} />}
      </Card>}
    <LocationCard {...props} />
    <WhereCard />
  </>;
}

/** My location on this trip: what happens to it now, why, and the one button that changes it. Consent, hiding and GPS behind one answer. */
export function LocationCard({ sharing, setSharing, gpsOn, setGpsOn }: {
  sharing: boolean; setSharing: (on: boolean) => void; gpsOn: boolean; setGpsOn: (on: boolean) => void; partners: string[];
}) {
  const game = useGame();
  const ready = game.ready;
  if (!ready) return null;
  const me = ready.data.me;
  const now = game.location;
  const until = now.id === 'hidden' && me?.hidden_until ? new Date(me.hidden_until).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }) : '';
  const active = game.phase === 'ACTIVE';
  return <Card>
    <View accessibilityLiveRegion="polite" style={{ gap: 4 }}>
      <Text style={{ color: color.muted, ...type.label }}>내 위치</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: toneColor[now.tone] }} />
        <Text style={{ flex: 1, color: color.text, ...type.title }}>{now.label}{until ? ` · ${until}까지` : ''}</Text></View>
      <P soft>{now.reason}</P>
    </View>
    {now.fix && <Btn tone="pink" icon={now.fix.do === 'help' ? 'settings' : 'locate'} label={now.fix.label} onPress={() => game.fixLocation(now.fix!.do)} />}
    {sharing && active && <Row>
      <Btn grow small tone="plain" icon="eyeOff" label="30분 숨기기" onPress={() => game.hide(30)} />
      <Btn grow small tone="plain" icon="close" label="위치 공유 끄기" onPress={() => setSharing(false)} /></Row>}
    {(active || gpsOn) && <Fold title="위치 설정" hint="GPS, 이동 경로, 앱을 닫아도 공유">
      <Btn small tone="plain" icon="locate" label={gpsOn ? '이 휴대폰의 GPS 끄기' : 'GPS 켜기'} onPress={() => setGpsOn(!gpsOn)} />
      {active && me?.consent && <Btn small tone={me.record_route ? 'mint' : 'plain'} icon="route"
        label={me.record_route ? '이동 경로 기록 중 (끄기)' : '이동 경로도 기록하기'}
        onPress={() => void locationPrefs(ready.trip.id, { record_route: !me.record_route })
          .then(() => ready.query.refetch()).then(() => game.toast(me.record_route ? '경로 기록을 껐어요' : '이 여행 동안 내 이동 경로를 기록해요'))
          .catch(error => notify('바꾸지 못했어요', socialProblem(error)))} />}
      {active && <BackgroundCard />}
    </Fold>}
  </Card>;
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
  if (!ready) return null;
  if (!owner) return <P soft>메이트 초대는 여행을 만든 사람이 할 수 있어요.</P>;
  const { trip, data } = ready;
  const closed = game.phase === 'COMPLETED' || game.phase === 'CANCELLED';
  const candidates = (friends.data ?? []).filter(f => !data.members.some(m => m.user_id === f.card.user_id));
  async function invite() {
    setBusy(true);
    try {
      const { invited } = await social.invite(trip.id, picked);
      setPicked([]);
      game.toast(`${invited}명에게 초대를 보냈어요. 수락하면 지도에 나타나요`);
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
      <View ref={anchor('sheet:invite-code')} collapsable={false}><Btn tone={made || code.data ? 'plain' : 'butter'} icon="qr" label={made || code.data ? '새 코드 만들기 (이전 코드 중지)' : '초대 코드 만들기'} disabled={busy} onPress={() => void make()} /></View>
      {!!(made || legacy) && <View ref={anchor('sheet:invite')} collapsable={false} style={{ gap: spacing.sm }}>
        {made ? <CodeCard code={made} link={link} hint={`${hours === 168 ? 7 : hours / 24}일 동안 최대 10명 · ${approval ? '내가 승인해야 들어와요' : '열면 바로 들어와요'}`} />
          : <Text selectable style={{ color: g.ink, fontSize: 14, fontWeight: '700' }}>{link}</Text>}
        <Row>
          <Btn small tone="plain" icon="share" label="공유하기" onPress={() => void shareText(`「${trip.name}」 여행에 같이 가요! 링크를 열고 참여해 주세요.`, link)} />
          {!!made && <Btn small tone="plain" icon="copy" label="코드 복사" onPress={() => void copy(made, '초대 코드를 복사했어요')} />}
        </Row>
      </View>}
      <Fold title="코드 설정" hint={`${hours === 168 ? 7 : hours / 24}일 동안 · ${approval ? '승인 후 참여' : '바로 참여'}`}>
      <Row>
        {[24, 72, 168].map(h => <Chip key={h} label={h === 168 ? '7일' : h / 24 + '일'} active={hours === h} onPress={() => setHours(h)} />)}
        <Chip label={approval ? '승인 후 참여' : '바로 참여'} active={!approval} icon={approval ? 'hold' : 'check'} onPress={() => setApproval(!approval)} />
      </Row>
      </Fold>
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
      <Btn small tone="plain" icon="shirt" label="캐릭터 바꾸기" onPress={() => router.push('/character')} />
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
