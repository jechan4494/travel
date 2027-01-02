// "여기 어때?": asking mates about a place, their answers, and talking it over. Talking uses the place's comments.
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated';
import { Text } from '@/components/Text';
import { Icon } from '@/components/Icon';
import { iga } from '@/lib/korean';
import { color, radius, shadow, spacing, type } from '@/theme/tokens';
import { member, placeName, type Saved } from '@/types/adventure';
import type { Ask } from '../ask-api';
import { chat, namesOf, waitingFor } from '../asks';
import { avatarOf } from '../characters';
import { clearDrafts, useDraft } from '../drafts';
import { useGame } from '../game';
import { tripToday } from '@/features/trips/model';
import { tripDays } from '../stays';
import { Btn, Chip, DayChips, Footer, Input, P, Press, Row } from '../ui';
import { Portrait } from './AvatarView';

const openers = ['잠깐 들르자!', '여기서 밥 먹자!', '구경하고 가자!', '같이 사진 찍자!'];
const dayLabel = (d: string, days: string[]) => `Day ${days.indexOf(d) + 1} · ${d.slice(5).replace('-', '/')}`;

/** The mates a question goes to, by name. */
export function useMates() {
  const game = useGame();
  const data = game.ready?.data;
  return data ? namesOf(data.members.filter(m => m.user_id !== game.me).map(m => member(data, m.user_id))) : '';
}

/** The sheet where the question is written: a word about it and maybe a day, both optional. */
export function AskSheet({ saved }: { saved: string }) {
  const game = useGame();
  const mates = useMates();
  const key = 'ask:' + saved + ':';
  const [note, setNote] = useDraft(key + 'note', '');
  const [picked, setDay] = useDraft(key + 'day', '');
  const [busy, setBusy] = useState(false);
  if (!game.ready) return null;
  const { data, trip } = game.ready;
  const days = tripDays(trip.start_date, trip.end_date), today = tripToday(trip);
  // A day chosen in a draft may be over by now.
  const day = picked >= today ? picked : '';
  return <>
    <Text style={{ color: color.text, ...type.title }}>「{placeName(data, saved)}」 들르는 거 어때?</Text>
    <P soft>{mates}에게 알림이 가요. 좋다고 하면 들를 곳에 추가돼요.</P>
    <Row>{openers.map(o => <Chip key={o} label={o} active={note === o} onPress={() => setNote(note === o ? '' : o)} />)}</Row>
    <Input label="한마디 (선택)" value={note} maxLength={200} onChangeText={setNote} placeholder="예: 숙소 가는 길에 있어!" />
    {days.length > 1 && <DayChips days={days} today={today} value={day} none="날짜는 나중에" onPick={setDay} />}
    <Footer><Btn icon="users" label={`${mates}에게 물어보기`} disabled={busy} onPress={async () => {
      setBusy(true);
      try { if (await game.askPlace(saved, note.trim(), day || null)) { clearDrafts(key); game.open({ type: 'place', saved }); } }
      finally { setBusy(false); }
    }} /></Footer>
  </>;
}

/** What was said about a place, and a line to say more. */
export function PlaceChat({ place }: { place: Saved }) {
  const game = useGame();
  const { data, trip, busy, act } = game.ready!;
  const [text, setText] = useDraft('chat:' + place.id, '');
  useEffect(() => { chat.open = place.id; return () => { if (chat.open === place.id) chat.open = null; }; }, [place.id]);
  const said = (data.place_comments ?? []).filter(c => c.saved_id === place.id);
  return <>
    {said.map(c => { const mine = c.user_id === game.me;
      return <View key={c.id} style={{ flexDirection: 'row', justifyContent: mine ? 'flex-end' : 'flex-start', alignItems: 'center', gap: 4 }}>
        {(mine || trip.owner_id === game.me) && <Press label={`메시지 삭제: ${c.body}`} disabled={busy} hitSlop={10}
          onPress={() => void act('place_comment_delete', { id: c.id })}><Icon name="close" size={14} color={color.faint} /></Press>}
        <View style={{ maxWidth: '82%', gap: 2, alignItems: mine ? 'flex-end' : 'flex-start' }}>
          {!mine && <Text style={{ color: color.muted, ...type.caption }}>{member(data, c.user_id)}</Text>}
          <View style={{ backgroundColor: mine ? color.primarySoft : color.sunken, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 8 }}>
            <Text style={{ color: color.text, ...type.body }}>{c.body}</Text></View>
        </View>
      </View>; })}
    <Row style={{ flexWrap: 'nowrap', alignItems: 'flex-end' }}>
      <View style={{ flex: 1 }}><Input label="메시지" value={text} maxLength={500} onChangeText={setText} placeholder="의견을 남겨요" /></View>
      <Btn small label="보내기" disabled={busy || !text.trim()} onPress={async () => {
        if (await act('place_comment', { saved_id: place.id, body: text.trim() })) setText('');
      }} />
    </Row>
  </>;
}

/** On the place's sheet: the question, who said what, and the talk. */
export function AskCard({ place, ask }: { place: Saved; ask: Ask }) {
  const game = useGame();
  const mates = useMates();
  const [busy, setBusy] = useState(false);
  const { data, trip } = game.ready!;
  const mine = ask.from_user === game.me, days = tripDays(trip.start_date, trip.end_date);
  const answered = ask.answers.find(r => r.user_id === game.me);
  const run = async (task: () => Promise<unknown>) => { setBusy(true); try { await task(); } finally { setBusy(false); } };
  const title = ask.status === 'added' ? '들를 곳에 추가했어요!' : ask.status === 'declined' ? '이번에는 안 들르기로 했어요'
    : mine ? `${mates}의 답을 기다리고 있어요` : `${iga(member(data, ask.from_user))} 물어봤어요. 여기 어때?`;
  return <View style={{ backgroundColor: color.surface, borderRadius: radius.lg, borderWidth: 2, padding: spacing.lg, gap: spacing.sm,
    borderColor: ask.status === 'added' ? color.primary : ask.status === 'declined' ? color.line : color.secondary }}>
    <Row style={{ flexWrap: 'nowrap' }}>
      <Icon name={ask.status === 'added' ? 'check' : 'users'} size={18} color={ask.status === 'added' ? color.primaryInk : color.secondaryInk} active />
      <Text accessibilityRole="header" style={{ flex: 1, color: color.text, ...type.heading }}>{title}</Text>
    </Row>
    {(!!ask.note || !!ask.day) && <P>{[ask.note && `“${ask.note}”`, ask.day && dayLabel(ask.day, days)].filter(Boolean).join(' · ')}</P>}
    {ask.answers.map(r => <P soft key={r.user_id}>{r.user_id === game.me ? '나' : member(data, r.user_id)}: {r.yes ? '좋아!' : '이번에는 글쎄'}</P>)}
    {ask.status === 'open' && !mine && <Row style={{ flexWrap: 'nowrap' }}>
      <Btn grow small icon="heart" label="좋아!" disabled={busy} onPress={() => void run(() => game.answerAsk(ask, true))} />
      {!answered && <Btn grow small tone="plain" label="글쎄" disabled={busy} onPress={() => void run(() => game.answerAsk(ask, false))} />}
    </Row>}
    {ask.status === 'open' && mine && <Btn small tone="plain" label="물어본 것 취소" disabled={busy} onPress={() => void run(() => game.cancelAsk(ask))} />}
    {ask.status === 'added' && !data.items.some(i => i.saved_id === place.id) && <Btn small tone="mint" icon="itinerary" label="일정에 시간 정하기"
      onPress={() => game.open({ type: 'schedule', saved: place.id }, 'half')} />}
    <PlaceChat place={place} />
  </View>;
}

/** Over the map: a mate asks about a place. One tap answers; tapping the card opens the place to talk about it. */
export function AskBanner({ bottom }: { bottom: number }) {
  const game = useGame();
  const [busy, setBusy] = useState(false);
  const waiting = waitingFor(game.asks, game.me), ask = waiting[0];
  if (!game.ready || !ask) return null;
  const { data } = game.ready;
  const who = member(data, ask.from_user), look = avatarOf(data.members.find(m => m.user_id === ask.from_user));
  const answer = async (yes: boolean) => { setBusy(true); try { await game.answerAsk(ask, yes); } finally { setBusy(false); } };
  const button = { height: 46, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' } as const;
  return <Animated.View key={ask.id} entering={FadeInDown.springify().damping(16)} exiting={FadeOut} accessibilityRole="alert"
    accessibilityLabel={`${who}님의 질문: 여기 어때? ${placeName(data, ask.saved_id)}`}
    style={{ position: 'absolute', left: 12, right: 72, bottom, backgroundColor: color.surface, borderRadius: radius.lg, padding: 12,
      gap: 10, ...shadow.float, borderWidth: 2, borderColor: color.secondary }}>
    <Press label={`${placeName(data, ask.saved_id)} 보고 답장하기`} scaleTo={0.98} onPress={() => game.open({ type: 'place', saved: ask.saved_id })}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: color.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Portrait model={look.model} look={look.look} size={40} mood="happy" />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ color: color.secondaryInk, fontSize: 12, fontWeight: '800' }}>{who}님: 여기 어때?{waiting.length > 1 ? ` (+${waiting.length - 1})` : ''}</Text>
        <Text numberOfLines={2} style={{ color: color.text, fontSize: 15, lineHeight: 20, fontWeight: '800' }}>{placeName(data, ask.saved_id)}</Text>
        <Text numberOfLines={1} style={{ color: color.muted, fontSize: 12 }}>{ask.note ? `“${ask.note}”` : '눌러서 어떤 곳인지 보기'}</Text>
      </View>
    </Press>
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <View style={{ flex: 1 }}><Press label="좋아!" disabled={busy} onPress={() => void answer(true)} scaleTo={0.95} style={{ ...button, backgroundColor: color.primary }}>
        <Text style={{ color: color.onPrimary, fontWeight: '800', fontSize: 15 }}>좋아!</Text></Press></View>
      <View style={{ flex: 1 }}><Press label="글쎄" disabled={busy} onPress={() => void answer(false)} scaleTo={0.95} style={{ ...button, backgroundColor: color.sunken }}>
        <Text style={{ color: color.text, fontWeight: '800', fontSize: 15 }}>글쎄</Text></Press></View>
    </View>
  </Animated.View>;
}

