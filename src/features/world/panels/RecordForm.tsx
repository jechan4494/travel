import { useState } from 'react';
import { View } from 'react-native';
import { PhotoView, uploadPhoto } from '@/features/collection/Photos';
import { confirmAction } from '@/lib/dialog';
import { read, remember } from '@/services/offline';
import { member, placeName, type Experience, type Quest, type RecordKind } from '@/types/adventure';
import { dex } from '../dex';
import { useGame } from '../game';
import { Btn, Card, Chip, Input, P, Row, Stars } from '../ui';

const kinds: Record<RecordKind, { label: string; title?: string; titleHint?: string; rating?: string; body: string;
  bodyHint: string; amount?: string }> = {
  food: { label: '🍜 음식', title: '실제 먹은 메뉴', titleHint: '예: 돈코츠 라멘', rating: '별점', body: '여행 추억 메모',
    bodyHint: '줄 서서 기다린 보람이 있었다', amount: '실제 지출 금액' },
  sight: { label: '🏯 관광', title: '실제로 한 활동', titleHint: '예: 글리코 사인 앞에서 사진', rating: '별점', body: '소감 · 추억 메모',
    bodyHint: '밤 풍경이 정말 예뻤다' },
  shop: { label: '🛍️ 쇼핑', title: '구매한 물건', titleHint: '예: 손목시계', rating: '별점', body: '추억 메모',
    bodyHint: '선물용으로 포장', amount: '실제 지출 금액' },
  other: { label: '✏️ 기타', body: '자유 기록', bodyHint: '오늘 있었던 일을 자유롭게 남겨요' },
};

/** "2026-12-17 14:05" in local time <-> ISO with offset, so the server keeps the real moment. */
function localStamp(iso: string) {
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

export function RecordForm({ saved, quest, kind: initialKind, existing, simulated }: {
  saved?: string | null; quest?: Quest | null; kind?: RecordKind; existing?: Experience; simulated?: boolean;
}) {
  const game = useGame();
  const ready = game.ready;
  const currencyKey = 'currency-' + ready?.trip.id;
  const [kind, setKind] = useState<RecordKind>(existing?.kind ?? initialKind ?? 'other');
  // A quest's plan (menu, activity, budget) pre-fills what actually happened; edit freely.
  const planned = initialKind === 'food' ? quest?.menu : quest?.activity;
  const [title, setTitle] = useState(existing?.title ?? planned ?? '');
  const [body, setBody] = useState(existing?.body ?? '');
  const [rating, setRating] = useState<number | null>(existing?.rating ?? null);
  const [amount, setAmount] = useState(existing?.amount != null ? String(existing.amount) : '');
  const [currency, setCurrency] = useState(existing?.currency ?? quest?.budget_currency ?? read<string>(currencyKey) ?? 'KRW');
  const [together, setTogether] = useState(existing?.together ?? (ready ? ready.data.members.length > 1 : false));
  const [when, setWhen] = useState(localStamp(existing?.visited_at ?? new Date().toISOString()));
  if (!ready) return <P soft>여행을 선택하면 기록을 남길 수 있어요.</P>;
  const { data, busy, act } = ready;
  const place = existing?.saved_id ?? saved ?? null;
  const spec = kinds[kind];
  const visitedAt = parseStamp(when);
  const amountOk = !spec.amount || !amount.trim() || (/^\d+(\.\d{1,3})?$/.test(amount.trim()) && +amount > 0 && /^[A-Z]{3}$/.test(currency));
  const valid = !!visitedAt && amountOk;

  async function save() {
    const payload = {
      kind, together, title: spec.title && title.trim() ? title.trim() : null,
      body: body.trim() ? body : null, rating: spec.rating ? rating : null,
      amount: spec.amount && amount.trim() ? amount.trim() : null,
      currency: spec.amount && amount.trim() ? currency : null,
      visited_at: visitedAt,
    };
    if (payload.currency) remember(currencyKey, payload.currency);
    if (existing) {
      if (await act('record_edit', { id: existing.id, ...payload })) game.toast('기록을 고쳤어요');
      return;
    }
    const firstTime = payload.title && (kind === 'food' || kind === 'sight' || kind === 'shop')
      && !dex(data.experiences, kind).some(e => e.key === payload.title!.toLowerCase().replace(/\s+/g, ' '));
    const result = await act('record', { ...payload, saved_id: place, quest_id: quest?.id ?? null, manual: true,
      simulated: !!simulated });
    if (result?.delta) game.stage.pop(game.me, `+${result.delta} XP`);
    if (!result?.id) return;
    const ids = game.stage.frame().actors.map(a => together ? a.id : a.me ? a.id : '').filter(Boolean);
    game.stage.cheer(ids);
    if (firstTime) game.celebrate({ title: { food: '음식 도감 등록!', sight: '관광 도감 등록!', shop: '쇼핑 도감 등록!' }[kind as 'food'],
      lines: [payload.title!, rating ? '★'.repeat(rating) : ''].filter(Boolean) });
    else game.toast('✍️ 추억을 기록했어요');
    const fresh = await ready!.query.refetch();
    const created = fresh.data?.experiences.find(e => e.id === result.id);
    if (created) game.open({ type: 'record', existing: created });
  }

  return <>
    {quest && <Card tone="mint"><P bold>📜 {quest.name}</P><P soft>완료한 퀘스트에 경험을 덧붙여요. 원하는 항목만 써도 돼요.</P></Card>}
    {place && <P soft>📍 {placeName(data, place)}</P>}
    <Row>{(Object.keys(kinds) as RecordKind[]).map(k => <Chip key={k} label={kinds[k].label} active={kind === k} onPress={() => setKind(k)} />)}</Row>
    {spec.title && <Input label={spec.title} value={title} maxLength={80} placeholder={spec.titleHint} onChangeText={setTitle} />}
    {spec.amount && <Row style={{ flexWrap: 'nowrap' }}>
      <View style={{ flex: 2 }}><Input label={spec.amount} value={amount} keyboardType="decimal-pad" placeholder="0" onChangeText={setAmount} /></View>
      <View style={{ flex: 1 }}><Input label="통화" value={currency} maxLength={3} autoCapitalize="characters"
        onChangeText={v => setCurrency(v.toUpperCase())} /></View>
    </Row>}
    {spec.rating && <Stars label={spec.rating} value={rating} onChange={setRating} />}
    <Input label={spec.body} value={body} maxLength={2000} multiline placeholder={spec.bodyHint} onChangeText={setBody} />
    <Input label="방문 시간 (YYYY-MM-DD HH:mm)" value={when} onChangeText={setWhen} />
    {data.members.length > 1 && <Row>
      <Chip label="👫 함께 쓴 기록" tone="pink" active={together} onPress={() => setTogether(true)} />
      <Chip label="🙋 나의 기록" tone="pink" active={!together} onPress={() => setTogether(false)} />
    </Row>}
    {!amountOk && <P soft>금액은 숫자로, 통화는 JPY처럼 영문 3자로 입력하세요.</P>}
    {!visitedAt && <P soft>방문 시간을 2026-12-17 14:05 형식으로 입력하세요.</P>}
    <Row>
      <Btn grow tone="mint" label={existing ? '수정 저장' : '기록 저장'} disabled={busy || !valid} onPress={save} />
      <Btn tone="plain" label="닫기" onPress={() => game.open(place ? { type: 'place', saved: place } : { type: 'home' })} />
    </Row>
    {simulated && !existing && <P soft>🧭 이동 연출로 도착한 곳이라 가상 방문으로 기록돼요 (경험치 없음).</P>}
    {existing && <Reviews record={existing} />}
    {existing && <RecordPhotos record={existing} />}
  </>;
}

/** 각자의 한줄평: one short line per person on the same memory. */
function Reviews({ record }: { record: Experience }) {
  const game = useGame();
  const { data, busy, act } = game.ready!;
  const comments = data.comments ?? [];
  const mine = comments.find(c => c.experience_id === record.id && c.user_id === game.me);
  const [text, setText] = useState(mine?.body ?? '');
  return <View style={{ gap: 8 }}>
    <P bold>💬 각자의 한줄평</P>
    {data.members.filter(m => m.user_id !== game.me).map(m => {
      const theirs = comments.find(c => c.experience_id === record.id && c.user_id === m.user_id);
      return <P key={m.user_id} soft>{member(data, m.user_id)}: {theirs ? theirs.body : '아직 안 남겼어요'}</P>;
    })}
    <Input label="내 한줄평" value={text} maxLength={140} placeholder="예: 국물 한 방울도 안 남김!" onChangeText={setText} />
    <Btn small tone="pink" label={mine ? '한줄평 고치기' : '한줄평 남기기'} disabled={busy || text === (mine?.body ?? '')}
      onPress={async () => { if (await act('comment', { experience_id: record.id, body: text })) game.toast('💬 한줄평을 남겼어요'); }} />
  </View>;
}

function RecordPhotos({ record }: { record: Experience }) {
  const game = useGame();
  const [loading, setLoading] = useState(false);
  const photos = game.ready!.data.photos.filter(p => p.experience_id === record.id);
  return <View style={{ gap: 8 }}>
    <P bold>📷 사진 {photos.length}</P>
    {photos.map(p => <PhotoView key={p.id} photo={p} />)}
    <Btn tone="sky" label={loading ? '업로드 중…' : '📷 사진 추가'} disabled={loading} onPress={async () => {
      setLoading(true);
      try { if (await uploadPhoto(game.state, { saved: record.saved_id, experience: record.id })) game.toast('📷 사진을 붙였어요'); }
      finally { setLoading(false); }
    }} />
  </View>;
}

export function RecordCard({ record: r }: { record: Experience }) {
  const game = useGame();
  const { data, trip, busy, act } = game.ready!;
  const photos = data.photos.filter(p => p.experience_id === r.id);
  const mine = r.user_id === game.me || r.together || trip.owner_id === game.me;
  const remove = () => confirmAction('기록을 삭제할까요?', r.title ?? '', () => void act('record_delete', { id: r.id }), '삭제');
  return <Card tone={r.together ? 'pink' : 'plain'}>
    <P bold>{kinds[r.kind].label.split(' ')[0]} {r.title ?? kinds[r.kind].label.split(' ')[1]}
      {r.amount != null ? `  ·  ${Number(r.amount).toLocaleString('ko-KR')} ${r.currency}` : ''}</P>
    {r.rating != null && <Stars label={kinds[r.kind].rating ?? '평점'} value={r.rating} />}
    {!!r.body && <P>{r.body}</P>}
    {(data.comments ?? []).filter(c => c.experience_id === r.id).map(c =>
      <P key={c.id} soft>💬 {member(data, c.user_id)}: {c.body}</P>)}
    <P soft>{r.together ? '👫 함께 · ' : ''}{member(data, r.user_id)} · {localStamp(r.visited_at)}</P>
    {photos.slice(0, 1).map(p => <PhotoView key={p.id} photo={p} />)}
    {mine && <Row>
      <Btn small tone="plain" label="✏️ 수정 · 사진" onPress={() => game.open({ type: 'record', existing: r })} />
      <Btn small tone="plain" label="🗑" disabled={busy} onPress={remove} />
    </Row>}
  </Card>;
}
