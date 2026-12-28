import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Failed, Loading } from '@/features/world/ui';
import { Text, TextInput } from '@/components/Text';
import { Icon } from '@/components/Icon';
import { ChibiFace } from '@/features/character/ChibiView';
import { Portrait } from '@/features/world/panels/AvatarView';
import { useUser } from '@/features/auth/user';
import { confirmAction, notify } from '@/lib/dialog';
import { read, remember } from '@/services/offline';
import { color, radius, spacing, touch, type } from '@/theme/tokens';
import type { Relation } from '@/types/adventure';
import { FRIEND_CODE, normalizeCode, relationLabel, relations, socialProblem, useFriendRequests, useFriends, useProfile,
  useSocial, type Card as Person } from './api';
import { PhotoCircle } from './ProfilePhoto';
import { CodeCard, codeLink, copy, openScanner, shareText } from './Share';

export function Face({ person, size = 44 }: { person: Pick<Person, 'look'> & { photo?: string | null }; size?: number }) {
  const look = person.look;
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color.accentSoft, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: look?.accent ?? color.line }}>
    {look?.base === 'boy' || look?.base === 'girl' ? <Portrait look={look} size={size - 4} /> : <ChibiFace look={look} size={size - 2} />}
    {/* A profile photo, when set and visible to me, covers the character face. */}
    {!!person.photo && <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}><PhotoCircle path={person.photo} size={size - 4} /></View>}
  </View>;
}

function Small({ label, icon, onPress, tone = 'plain', disabled }: { label: string; icon?: string; onPress: () => void;
  tone?: 'plain' | 'pink' | 'mint'; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
    style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 4, height: 44, paddingHorizontal: 13,
      borderRadius: radius.md, opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
      backgroundColor: tone === 'pink' ? color.primary : tone === 'mint' ? color.primarySoft : color.sunken })}>
    {!!icon && <Icon name={icon} size={16} color={tone === 'pink' ? color.onPrimary : tone === 'mint' ? color.primaryInk : color.text}
      active={tone !== 'plain'} />}
    <Text style={{ color: tone === 'pink' ? color.onPrimary : tone === 'mint' ? color.primaryInk : color.text, fontWeight: '700',
      fontSize: 13 }}>{label}</Text>
  </Pressable>;
}

function RelationPicker({ value, onChange }: { value: Relation; onChange: (r: Relation) => void }) {
  return <View style={{ flexDirection: 'row', gap: 6 }}>
    {relations.map(r => <Pressable key={r.id} accessibilityRole="radio" accessibilityState={{ checked: value === r.id }}
      onPress={() => onChange(r.id)} style={{ flex: 1, height: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center',
        backgroundColor: value === r.id ? color.secondary : color.surface, borderWidth: 1, borderColor: color.line }}>
      <Text style={{ color: color.text, fontWeight: '800', fontSize: 13 }}>{r.label}</Text>
    </Pressable>)}
  </View>;
}

const box = { backgroundColor: color.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: color.line, padding: spacing.md,
  gap: spacing.sm } as const;

/** Enter (or scan) a friend code, see who it is, choose how they relate to me, send the request. */
export function AddFriend({ initial }: { initial?: string }) {
  const social = useSocial();
  const [code, setCode] = useState(initial ?? '');
  const [found, setFound] = useState<Awaited<ReturnType<typeof social.find>> | null>(null);
  const [relation, setRelation] = useState<Relation>('friend');
  const [busy, setBusy] = useState(false);
  const normal = normalizeCode(code);
  async function look(value = normal) {
    if (!FRIEND_CODE.test(value)) { notify('코드를 확인해 주세요', '친구 코드는 CHAN-7K29처럼 생겼어요.'); return; }
    setBusy(true);
    try {
      const result = await social.find(value);
      setFound(result);
      if (!result.found) notify('친구를 찾지 못했어요', '코드가 바뀌었거나 잘못 입력했을 수 있어요.');
    } catch (error) { notify('찾지 못했어요', socialProblem(error)); }
    finally { setBusy(false); }
  }
  useEffect(() => {
    // A friend link opened before signing in, or a scanned code: look it up at once.
    const held = initial ?? read<string>('pending-friend');
    if (held && FRIEND_CODE.test(normalizeCode(held))) {
      remember('pending-friend', undefined);
      // A one-time hand-over from a link or the scanner, not derived state.
      setCode(held); // eslint-disable-line react-hooks/set-state-in-effect
      void look(normalizeCode(held));
    }
  }, [initial]); // eslint-disable-line react-hooks/exhaustive-deps
  async function send() {
    if (!found?.card) return;
    setBusy(true);
    try {
      const result = await social.ask(found.card.user_id, relation);
      notify(result.status === 'accepted' ? '친구가 되었어요!' : '친구 요청을 보냈어요',
        result.status === 'accepted' ? `${found.card.nickname}님도 나에게 요청했었어요. 이제 친구예요.`
          : `${found.card.nickname}님이 수락하면 친구 목록에 나타나요. 친구가 되어도 위치는 공유되지 않아요.`);
      setFound(null); setCode('');
    } catch (error) { notify('요청하지 못했어요', socialProblem(error)); }
    finally { setBusy(false); }
  }
  return <View style={box}>
    <Text style={{ color: color.text, ...type.heading }}>친구 코드로 추가</Text>
    <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
      <TextInput value={code} onChangeText={t => { setCode(t); setFound(null); }} autoCapitalize="characters" autoCorrect={false}
        maxLength={60} placeholder="CHAN-7K29" placeholderTextColor={color.faint} accessibilityLabel="친구 코드"
        onSubmitEditing={() => void look()} returnKeyType="search"
        style={{ flex: 1, minWidth: 0, minHeight: touch, borderRadius: radius.md, borderWidth: 1, borderColor: color.lineStrong, paddingHorizontal: 12,
          fontSize: 17, letterSpacing: 1, color: color.text, backgroundColor: color.bg }} />
      {busy ? <ActivityIndicator color={color.primary} /> : <Small label="찾기" tone="pink" onPress={() => void look()} />}
      <Pressable accessibilityRole="button" accessibilityLabel="QR 스캔" onPress={() => openScanner('friend')}
        style={{ width: touch, height: touch, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center',
          backgroundColor: color.accent }}>
        <Icon name="scan" size={20} color={color.text} active />
      </Pressable>
    </View>
    {found?.found && found.card && <View style={{ gap: spacing.sm, padding: spacing.sm, borderRadius: radius.md, backgroundColor: color.accentSoft }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Face person={found.card} size={56} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: color.text, ...type.title }}>{found.card.nickname}</Text>
          <Text style={{ color: color.muted, ...type.caption }}>{found.card.code}</Text>
        </View>
      </View>
      {found.friend ? <Text style={{ color: color.secondaryInk, fontWeight: '800' }}>이미 친구예요</Text>
        : found.pending === 'sent' ? <Text style={{ color: color.muted, fontWeight: '800' }}>요청을 보내고 기다리는 중이에요</Text>
        : <>
          <Text style={{ color: color.muted, ...type.caption }}>나에게 이 사람은</Text>
          <RelationPicker value={relation} onChange={setRelation} />
          <Small label={found.pending === 'received' ? '요청 수락하기' : '친구 요청 보내기'} icon="addUser" tone="pink" disabled={busy}
            onPress={() => void send()} />
        </>}
    </View>}
  </View>;
}

/** 친구 tab: my code, requests, friends with relation, trips together, and actions. */
export function FriendsPanel() {
  const user = useUser();
  if (!user) return <SignedOut />;
  return <SignedInFriends />;
}

/** Logged out: a friend link waits on this device until sign-up or login, then opens here. */
function SignedOut() {
  const held = read<string>('pending-friend');
  return <View style={{ gap: spacing.md }}>
    <Text style={{ color: color.text, ...type.heading }}>{held ? `친구 코드 ${held}` : '친구와 함께 여행해요'}</Text>
    <Text style={{ color: color.muted, ...type.body }}>{held ? '로그인하거나 가입하면 이 친구를 바로 찾아 드려요.'
      : '로그인하면 친구 코드로 친구를 추가하고 함께 여행을 만들 수 있어요.'}</Text>
    <Pressable accessibilityRole="button" onPress={() => router.push('/settings')}
      style={{ minHeight: touch, borderRadius: radius.pill, backgroundColor: color.primary, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: color.onPrimary, fontWeight: '900' }}>로그인 · 회원가입</Text>
    </Pressable>
  </View>;
}

function SignedInFriends() {
  const profile = useProfile();
  const friends = useFriends();
  const requests = useFriendRequests();
  const social = useSocial();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [showCode, setShowCode] = useState(false);
  const code = profile.data?.code;
  const run = async (task: () => Promise<unknown>, done?: string) => {
    try { await task(); if (done) notify(done); } catch (error) { notify('처리하지 못했어요', socialProblem(error)); }
  };
  const list = (friends.data ?? []).filter(f => !query.trim() || f.card.nickname.toLowerCase().includes(query.trim().toLowerCase()));
  const received = requests.data?.received ?? [];
  const sent = requests.data?.sent ?? [];
  if (profile.isError && !profile.data) return <Failed title="친구 정보를 불러오지 못했어요" hint={socialProblem(profile.error)} busy={profile.isFetching} onRetry={() => void profile.refetch()} />;
  return <>
    <View style={box}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: color.muted, ...type.caption }}>내 친구 코드</Text>
          <Text selectable style={{ color: color.text, fontFamily: 'Jua', fontSize: 24, letterSpacing: 1.5 }}>{code ?? '…'}</Text>
        </View>
        <Small label={showCode ? '닫기' : 'QR'} icon="qr" onPress={() => setShowCode(!showCode)} />
      </View>
      {showCode && !!code && <CodeCard code={code} link={codeLink('friend', code)} hint="친구가 카메라로 찍으면 바로 나를 찾아요." />}
      <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
        <Small label="복사" icon="copy" disabled={!code} onPress={() => void copy(code!, '친구 코드를 복사했어요')} />
        <Small label="초대 링크 공유" icon="share" disabled={!code}
          onPress={() => void shareText(`TripQuest에서 같이 여행해요! 내 친구 코드: ${code}`, codeLink('friend', code!))} />
        <Small label="코드 새로 만들기" icon="undo" disabled={!code} onPress={() => confirmAction('친구 코드를 새로 만들까요?',
          '이전 코드와 링크로는 더 이상 나를 찾을 수 없어요. 이미 친구인 사람은 그대로예요.',
          () => void run(() => social.rotate(), '새 친구 코드를 만들었어요'), '새로 만들기')} />
      </View>
      <Text style={{ color: color.muted, ...type.caption }}>친구가 되어도 내 위치는 보이지 않아요. 같은 여행에서 위치 공유에 동의했을 때만 보여요.</Text>
    </View>

    <AddFriend />

    {received.length > 0 && <View style={box}>
      <Text style={{ color: color.text, ...type.heading }}>받은 친구 요청 {received.length}</Text>
      {received.map(r => <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Face person={r.card} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: color.text, ...type.heading }}>{r.card.nickname}</Text>
          <Text style={{ color: color.muted, ...type.caption }}>{relationLabel(r.relation)}(으)로 요청했어요</Text>
        </View>
        <Small label="수락" tone="pink" onPress={() => void run(() => social.answer(r.id, true), `${r.card.nickname}님과 친구가 되었어요`)} />
        <Small label="거절" onPress={() => void run(() => social.answer(r.id, false))} />
      </View>)}
    </View>}

    {sent.length > 0 && <View style={box}>
      <Text style={{ color: color.text, ...type.heading }}>보낸 요청</Text>
      {sent.map(r => <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Face person={r.card} size={36} />
        <Text style={{ flex: 1, color: color.text, fontWeight: '800' }}>{r.card.nickname} · 대기 중</Text>
        <Small label="취소" onPress={() => void run(() => social.cancel(r.id))} />
      </View>)}
    </View>}

    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Text style={{ flex: 1, color: color.text, ...type.title }}>친구 {friends.data?.length ?? 0}</Text>
      </View>
      {(friends.data?.length ?? 0) > 4 && <TextInput value={query} onChangeText={setQuery} placeholder="친구 검색" accessibilityLabel="친구 검색"
        placeholderTextColor={color.faint} style={{ minHeight: touch, borderRadius: radius.md, borderWidth: 1, borderColor: color.line,
          paddingHorizontal: 12, color: color.text, backgroundColor: color.surface }} />}
      {friends.isPending && <Loading rows={2} />}
      {friends.isError && !friends.data && <Failed title="친구 목록을 불러오지 못했어요" hint={socialProblem(friends.error)} busy={friends.isFetching} onRetry={() => void friends.refetch()} />}
      {friends.data?.length === 0 && <Text style={{ color: color.muted }}>아직 친구가 없어요. 친구 코드를 보내거나 친구의 코드를 입력해 보세요.</Text>}
      {list.map(f => <View key={f.card.user_id} style={box}>
        <Pressable accessibilityRole="button" onPress={() => setOpen(open === f.card.user_id ? null : f.card.user_id)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Face person={f.card} size={52} />
          <View style={{ flex: 1, gap: 2 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={{ color: color.text, ...type.heading }}>{f.card.nickname}</Text>
              <View style={{ backgroundColor: f.relation === 'lover' ? color.primarySoft : color.secondarySoft, borderRadius: radius.pill,
                paddingHorizontal: 8, paddingVertical: 2 }}>
                <Text style={{ fontSize: 11, fontWeight: '900', color: f.relation === 'lover' ? color.primaryInk : color.secondaryInk }}>
                  {relationLabel(f.relation)}</Text>
              </View>
            </View>
            <Text style={{ color: color.muted, ...type.caption }}>
              함께한 여행 {f.trips_together}번{f.active_trip ? ` · 지금 「${f.active_trip.name}」 함께하는 중` : ''}</Text>
          </View>
          <Icon name={open === f.card.user_id ? 'up' : 'down'} size={18} color={color.muted} />
        </Pressable>
        <Small label="함께 여행하기" icon="map" tone="mint"
          onPress={() => router.push({ pathname: '/trip/edit', params: { with: f.card.user_id } })} />
        {open === f.card.user_id && <View style={{ gap: spacing.sm }}>
          <Text style={{ color: color.muted, ...type.caption }}>관계 (나만 보는 표시예요)</Text>
          <RelationPicker value={f.relation} onChange={r => void run(() => social.label(f.card.user_id, r))} />
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Small label="친구 삭제" icon="trash" onPress={() => confirmAction('친구를 삭제할까요?',
              `${f.card.nickname}님과의 친구 관계가 양쪽 모두에서 사라져요. 함께한 여행은 그대로예요.`,
              () => void run(() => social.unfriend(f.card.user_id)), '삭제')} />
            <Small label="차단" icon="close" onPress={() => confirmAction('차단할까요?',
              `${f.card.nickname}님은 친구 코드로 나를 찾을 수 없고, 서로 요청과 초대를 보낼 수 없어요.`,
              () => void run(() => social.block(f.card.user_id)), '차단')} />
          </View>
        </View>}
      </View>)}
    </View>

    {(requests.data?.blocked.length ?? 0) > 0 && <View style={box}>
      <Text style={{ color: color.text, ...type.heading }}>차단한 사람</Text>
      {requests.data!.blocked.map(b => <View key={b.user_id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Text style={{ flex: 1, color: color.text }}>{b.nickname}</Text>
        <Small label="차단 해제" onPress={() => void run(() => social.unblock(b.user_id))} />
      </View>)}
    </View>}
  </>;
}
