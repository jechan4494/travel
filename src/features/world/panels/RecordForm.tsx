import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Text } from '@/components/Text';
import { Icon } from '@/components/Icon';
import { PhotoView, uploadPhoto } from '@/features/collection/Photos';
import { confirmAction } from '@/lib/dialog';
import { read, remember } from '@/services/offline';
import { color, radius, spacing, type } from '@/theme/tokens';
import { member, placeName, type Experience, type Quest, type RecordKind } from '@/types/adventure';
import { dex } from '../dex';
import { rootOf, tabSnap, useGame } from '../game';
import { tripDays } from '../stays';
import { Btn, Card, Chip, Clock, Fold, Footer, Input, P, Row, Section, Stars } from '../ui';

const kinds: Record<RecordKind, { label: string; icon: string; title?: string; titleHint?: string }> = {
  food: { label: '음식', icon: 'food', title: '먹은 메뉴', titleHint: '예: 장어덮밥' },
  sight: { label: '관광', icon: 'flag', title: '어디서', titleHint: '예: 글리코상 앞' },
  shop: { label: '쇼핑', icon: 'bag', title: '산 물건', titleHint: '예: 맞춤 키링' },
  other: { label: '기타', icon: 'sparkle' },
};

/** "2026-12-17 14:05" in local time <-> ISO with offset, so the server keeps the real moment. */
export function localStamp(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function parseStamp(text: string) {
  const m = text.trim().match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})$/);
  if (!m) return null;
  const d = new Date(+m[1]!, +m[2]! - 1, +m[3]!, +m[4]!, +m[5]!);
  return Number.isFinite(d.valueOf()) && d.getMonth() === +m[2]! - 1 ? d.toISOString() : null;
}

/**
 * The diary page that opens when a quest is completed. Every field is optional: save what
 * you remember now, or close it and fill it in later from 추억.
 */
export function RecordForm({ saved, quest, kind: initialKind, existing, simulated, proof }: {
  saved?: string | null; quest?: Quest | null; kind?: RecordKind; existing?: Experience; simulated?: boolean;
  /** The quest still needs this: 'photo' completes only once a photo is on the record, 'record' once the record is saved. */
  proof?: 'photo' | 'record';
}) {
  const game = useGame();
  const ready = game.ready;
  const currencyKey = 'currency-' + ready?.trip.id;
  const [kind, setKind] = useState<RecordKind>(existing?.kind ?? initialKind ?? 'other');
  const [title, setTitle] = useState(existing?.title ?? (initialKind === 'food' ? quest?.menu : null) ?? '');
  const [activity, setActivity] = useState(existing?.activity ?? (quest && initialKind !== 'food' ? quest.name : '') ?? '');
  const [body, setBody] = useState(existing?.body ?? '');
  const [rating, setRating] = useState<number | null>(existing?.rating ?? null);
  const [amount, setAmount] = useState(existing?.amount != null ? String(existing.amount) : '');
  const [currency, setCurrency] = useState(existing?.currency ?? quest?.budget_currency ?? read<string>(currencyKey) ?? 'JPY');
  const [revisit, setRevisit] = useState<boolean | null>(existing?.revisit ?? null);
  const [together, setTogether] = useState(existing?.together ?? (ready ? ready.data.members.length > 1 : false));
  const [when, setWhen] = useState(localStamp(existing?.visited_at ?? new Date().toISOString()));
  const [now] = useState(() => localStamp(new Date().toISOString()).slice(0, 10));
  if (!ready) return <P soft>여행을 선택하면 기록을 남길 수 있어요.</P>;
  const { data, busy, act } = ready;
  // The days it can have been: this trip's until today, and whatever is already chosen.
  const days = [...new Set([...tripDays(ready.trip.start_date, ready.trip.end_date).filter(d => d <= now).slice(-7), now, when.slice(0, 10)])].sort();
  const extras = (data.schema ?? 0) >= 3;
  const place = existing?.saved_id ?? saved ?? null;
  const spec = kinds[kind];
  const visitedAt = parseStamp(when);
  const amountOk = !amount.trim() || /^\d+(\.\d{1,3})?$/.test(amount.trim()) && +amount > 0;
  const valid = !!visitedAt && amountOk;
  const close = () => game.open(place ? { type: 'place', saved: place } : rootOf[game.tab], place ? 'half' : tabSnap[game.tab]);
  const author = existing ? member(data, existing.user_id) : member(data, game.me);

  async function save(withPhotos: boolean) {
    const payload: Record<string, unknown> = {
      kind, together, title: spec.title && title.trim() ? title.trim() : null,
      body: body.trim() ? body : null, rating, amount: amount.trim() || null,
      currency: amount.trim() ? currency : null, visited_at: visitedAt,
      ...(extras ? { activity: activity.trim() || null, revisit } : {}),
    };
    if (payload.currency) remember(currencyKey, payload.currency);
    if (existing) {
      if (await act('record_edit', { id: existing.id, ...payload })) game.toast('기록을 고쳤어요');
      return;
    }
    const firstTime = payload.title && (kind === 'food' || kind === 'sight' || kind === 'shop')
      && !dex(data.experiences, kind).some(e => e.key === String(payload.title).toLowerCase().replace(/\s+/g, ' '));
    const result = await act('record', { ...payload, saved_id: place, quest_id: quest?.id ?? null, manual: true,
      simulated: !!simulated });
    if (!result) return;
    if (result.queued && proof === 'record' && quest) { await game.completeLater(quest); return; }
    if (result.queued) { game.toast('아직 저장하지 못해 기록을 보관했어요. 자동으로 다시 보내고 한 번만 올라가요'); close(); return; }
    if (result.delta) game.stage.pop(game.me, `+${result.delta}점`);
    const ids = game.stage.frame().actors.map(a => together ? a.id : a.me ? a.id : '').filter(Boolean);
    game.stage.perform(ids, kind === 'food' ? 'eat' : 'photo', 2200);
    if (firstTime) game.celebrate({ title: { food: '음식 도감 등록!', sight: '관광 도감 등록!', shop: '쇼핑 도감 등록!' }[kind as 'food'],
      lines: [String(payload.title)], kind: 'badge' });
    else game.toast('추억을 기록했어요');
    if (!result.id) return;
    const fresh = await ready!.query.refetch();
    const created = fresh.data?.experiences.find(e => e.id === result.id);
    if (created) {
      game.open({ type: 'record', existing: created }, 'full');
      // A quest proven by its record: saving it is the proof, so complete the quest now.
      if (proof === 'record' && quest && !withPhotos) { await game.complete(quest, true); return; }
      if (withPhotos) {
        const added = await uploadPhoto(game.state, { saved: created.saved_id, experience: created.id });
        if (added) game.toast(`사진 ${added}장을 붙였어요`);
        if (proof && quest) {
          if (added || proof === 'record') await game.complete(quest, true);
          else { game.open({ type: 'record', existing: created, proof: 'photo' }, 'full'); game.toast('사진을 올려야 퀘스트가 완료돼요'); }
        }
      }
    }
  }

  return <>
    {quest && !existing && <Card tone="mint">
      <Row style={{ flexWrap: 'nowrap' }}>
        <Icon name="check" color={color.secondaryInk} active />
        <View style={{ flex: 1 }}><P bold>{quest.name}</P></View>
      </Row>
      <P soft>{proof === 'photo' ? '사진을 올리면 퀘스트가 완료돼요. 기억하고 싶은 것도 같이 적어 두세요.'
        : proof === 'record' ? '무엇을 했는지 기록을 남기면 퀘스트가 완료돼요.'
        : '퀘스트 완료! 기억하고 싶은 것만 적어요. 나중에 추억 탭에서 고칠 수 있어요.'}</P>
    </Card>}
    {proof === 'photo' && existing && <Card tone="butter"><P bold>아래 ‘사진 추가’로 사진을 올리면 퀘스트가 완료돼요</P></Card>}
    {place && <Row style={{ flexWrap: 'nowrap' }}><Icon name="pin" size={18} color={color.muted} />
      <P soft>{placeName(data, place)}</P></Row>}
    <Row>{(Object.keys(kinds) as RecordKind[]).map(k => <Chip key={k} icon={kinds[k].icon} label={kinds[k].label}
      active={kind === k} onPress={() => setKind(k)} />)}</Row>
    <Stars label="별점" value={rating} onChange={setRating} />
    <Input label="한 줄 감상" value={body} maxLength={2000} placeholder="예: 줄 서서 기다린 보람이 있었다" onChangeText={setBody} multiline />
    {spec.title && <Input label={spec.title} value={title} maxLength={80} placeholder={spec.titleHint} onChangeText={setTitle} />}
    <Fold title="더 적기" hint="무엇을, 쓴 돈, 시간, 누구와" open={!!existing}>
    {extras && <Input label="무엇을 했나요" value={activity} maxLength={120} placeholder="예: 야경 보면서 산책" onChangeText={setActivity} />}
    <Row style={{ flexWrap: 'nowrap', alignItems: 'flex-end' }}>
      <View style={{ flex: 1 }}><Input label="쓴 돈" value={amount} keyboardType="decimal-pad" placeholder="0" onChangeText={setAmount} /></View>
      <Row style={{ flexWrap: 'nowrap', paddingBottom: 4 }}>
        {['JPY', 'KRW'].map(c => <Chip key={c} label={c === 'JPY' ? '¥ 엔' : '₩ 원'} active={currency === c} onPress={() => setCurrency(c)} />)}
      </Row>
    </Row>
    {extras && <Section title="다시 오고 싶어요?">
      <Row>
        <Chip icon="heart" label="또 올래요" active={revisit === true} onPress={() => setRevisit(revisit === true ? null : true)} />
        <Chip label="한 번이면 충분" active={revisit === false} onPress={() => setRevisit(revisit === false ? null : false)} />
      </Row>
    </Section>}
    <Section title="언제 갔나요?">
      <Row>{days.map(d => <Chip key={d} label={d === now ? '오늘' : d.slice(5).replace('-', '/')} active={when.slice(0, 10) === d} onPress={() => setWhen(d + ' ' + when.slice(11))} />)}</Row>
      <Clock label="시간" value={when.slice(11)} onChange={time => setWhen(when.slice(0, 10) + ' ' + time)} />
    </Section>
    {data.members.length > 1 && <Row>
      <Chip icon="users" label="함께" active={together} onPress={() => setTogether(true)} />
      <Chip label={`${author}의 기록`} active={!together} onPress={() => setTogether(false)} />
    </Row>}
    {!amountOk && <P soft>금액은 숫자로 입력하세요.</P>}
    {!visitedAt && <P soft>시간을 14:05처럼 네 자리로 적어 주세요.</P>}
    </Fold>
    <Footer>
      {!(proof === 'photo' && !existing) && <Btn grow label={existing ? '수정 저장' : proof === 'record' ? '기록하고 퀘스트 완료' : '기록 저장'} icon="check" disabled={busy || !valid}
        onPress={() => void save(false)} />}
      {!existing && <Btn grow tone="mint" label={proof === 'photo' ? '사진 올리고 퀘스트 완료' : '사진도 올리기'} icon="camera"
        disabled={busy || !valid} onPress={() => void save(true)} />}
    </Footer>
    <Btn tone="plain" label={existing ? '닫기' : '나중에 쓰기'} onPress={close} />
    {simulated && !existing && <P soft>미리보기로 도착한 곳이라 가상 방문으로 기록돼요 (점수 없음).</P>}
    {existing && <RecordPhotos record={existing} proof={proof === 'photo'} />}
    {existing && <Reviews record={existing} />}
  </>;
}

/** 각자의 한 줄: one short line per person on the same memory. */
function Reviews({ record }: { record: Experience }) {
  const game = useGame();
  const { data, busy, act } = game.ready!;
  const comments = data.comments ?? [];
  const mine = comments.find(c => c.experience_id === record.id && c.user_id === game.me);
  const [text, setText] = useState(mine?.body ?? '');
  return <Section title="서로의 한 줄">
    {data.members.filter(m => m.user_id !== game.me).map(m => {
      const theirs = comments.find(c => c.experience_id === record.id && c.user_id === m.user_id);
      return <P key={m.user_id} soft>{member(data, m.user_id)}: {theirs ? theirs.body : '아직 안 남겼어요'}</P>;
    })}
    <Input label="내 한 줄" value={text} maxLength={140} placeholder="예: 국물 한 방울도 안 남김" onChangeText={setText} />
    <Btn small tone="plain" label={mine ? '한 줄 고치기' : '한 줄 남기기'} disabled={busy || text === (mine?.body ?? '')}
      onPress={async () => { if (await act('comment', { experience_id: record.id, body: text })) game.toast('한 줄을 남겼어요'); }} />
  </Section>;
}

function RecordPhotos({ record, proof }: { record: Experience; proof?: boolean }) {
  const game = useGame();
  const quest = proof && record.quest_id ? game.ready!.data.quests.find(q => q.id === record.quest_id) : undefined;
  const [loading, setLoading] = useState(false);
  const photos = game.ready!.data.photos.filter(p => p.experience_id === record.id);
  return <Section title={`사진 ${photos.length}`} right={<Btn small tone="sky" icon="camera" label={loading ? '올리는 중…' : '사진 추가'}
    disabled={loading} onPress={async () => {
      setLoading(true);
      try {
        const n = await uploadPhoto(game.state, { saved: record.saved_id, experience: record.id });
        if (n) game.toast(`사진 ${n}장을 붙였어요`);
        if (n && quest && quest.status !== 'COMPLETED') await game.complete(quest, true);
      }
      finally { setLoading(false); }
    }} />}>
    {photos.length > 0 && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
      {photos.map(p => <PhotoView key={p.id} photo={p} thumb />)}
    </ScrollView>}
  </Section>;
}

export function RecordCard({ record: r }: { record: Experience }) {
  const game = useGame();
  const { data, trip, busy, act } = game.ready!;
  const photos = data.photos.filter(p => p.experience_id === r.id);
  const editable = r.user_id === game.me || r.together || trip.owner_id === game.me;
  const remove = () => confirmAction('기록을 삭제할까요?', r.title ?? '', () => void act('record_delete', { id: r.id }), '삭제');
  return <View style={{ backgroundColor: color.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: color.line, overflow: 'hidden' }}>
    {photos[0] && <PhotoView photo={photos[0]} />}
    <View style={{ padding: spacing.md, gap: 6 }}>
      <Row style={{ flexWrap: 'nowrap' }}>
        <Icon name={kinds[r.kind].icon} size={18} color={color.muted} />
        <Text numberOfLines={1} style={{ flex: 1, color: color.text, ...type.heading }}>
          {r.title ?? r.activity ?? data.quests.find(q => q.id === r.quest_id)?.name ?? (r.saved_id ? placeName(data, r.saved_id) : kinds[r.kind].label)}</Text>
        {r.rating != null && <Stars label="별점" value={r.rating} />}
      </Row>
      {!!r.body && <P>{r.body}</P>}
      {!!r.activity && r.title && <P soft>{r.activity}</P>}
      {(data.comments ?? []).filter(c => c.experience_id === r.id).map(c =>
        <P key={c.id} soft>{member(data, c.user_id)}: {c.body}</P>)}
      <Text style={{ color: color.muted, ...type.caption }}>
        {[r.together ? '함께' : member(data, r.user_id), localStamp(r.visited_at),
          r.amount != null ? `${r.currency === 'JPY' ? '¥' : r.currency === 'KRW' ? '₩' : r.currency + ' '}${Number(r.amount).toLocaleString('ko-KR')}` : '',
          r.revisit === true ? '또 올래요' : ''].filter(Boolean).join(' · ')}</Text>
      {editable && <Row>
        <Btn small tone="plain" icon="edit" label="수정 · 사진" onPress={() => game.open({ type: 'record', existing: r }, 'full')} />
        <Btn small tone="plain" icon="trash" label="삭제" disabled={busy} onPress={remove} />
      </Row>}
    </View>
  </View>;
}
