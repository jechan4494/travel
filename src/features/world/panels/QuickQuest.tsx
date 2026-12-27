// One sheet to make a quest in a few taps: pick what kind, keep the title it fills in from the place, save.
// Everything else (day, details, who, proof) waits behind "더 설정하기". With `to`, it is a suggestion to a mate instead:
// nothing is assigned until they accept.
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import { Icon } from '@/components/Icon';
import { anchor } from '@/features/tutorial/anchors';
import { color, radius, spacing, type } from '@/theme/tokens';
import { member, placeName, type Audience, type Proof, type QuestType } from '@/types/adventure';
import { useGame } from '../game';
import { clearDrafts, useDraft } from '../drafts';
import type { Picked } from '../places';
import { categories } from '../places';
import { finishLine, kindFor, quickKinds, quickTitle } from '../quest-flow';
import { duplicateOf, phaseOf, phases, proofs } from '../quests';
import { tripDays } from '../stays';
import { Btn, Card, Chip, Input, P, Row, Section } from '../ui';

export function QuickQuest({ saved, picked, kind: initialKind, to, name: initialName }: { saved?: string; picked?: Picked & { address?: string };
  kind?: QuestType; to?: string; name?: string }) {
  const game = useGame();
  const ready = game.ready;
  // Half-made quests survive going back to the map or the place, one draft per place.
  const key = `quick:${ready?.trip.id}:${saved ?? (picked ? `${picked.lat},${picked.lng}` : '')}:${to ?? ''}:${initialKind ?? ''}:${initialName ?? ''}:`;
  const [placeId, setPlaceId] = useDraft<string | null>(key + 'place', saved ?? null);
  const place = placeId ? game.savedPlace(placeId) : undefined;
  const placeInfo = place ? { name: place.label || place.name || '', category: place.category }
    : picked ? { name: picked.name, category: picked.category } : null;
  const [kind, setKindState] = useDraft<QuestType>(key + 'kind', initialKind ?? kindFor(placeInfo?.category));
  const [title, setTitle] = useDraft(key + 'title', initialName ?? quickTitle(initialKind ?? kindFor(placeInfo?.category), placeInfo));
  const [edited, setEdited] = useDraft(key + 'edited', !!initialName);
  const [more, setMore] = useState(false);
  const [day, setDay] = useDraft(key + 'day', '');
  const [details, setDetails] = useDraft(key + 'details', '');
  const [goals, setGoals] = useDraft(key + 'goals', '');
  const [audience, setAudience] = useDraft<Audience>(key + 'audience', 'all');
  const [proof, setProof] = useDraft<Exclude<Proof, 'manual'>>(key + 'proof', 'auto');
  const [busy, setBusy] = useState(false);
  if (!ready) return <P soft>여행을 선택하면 퀘스트를 만들 수 있어요.</P>;
  const { data, trip } = ready;
  const mates = data.members.filter(m => m.user_id !== game.me);
  const proposing = !!to;
  const together = proposing || kind === 'experience';
  const setKind = (next: QuestType) => {
    setKindState(next);
    if (!edited) setTitle(quickTitle(next, placeInfo));
  };
  const placeKey = place?.id ?? null;
  // A suggestion is not a quest yet (they may already have one like it): only creating checks for duplicates.
  const duplicate = !picked && !to ? duplicateOf(data.quests, title, placeKey) : undefined;
  const photoRequired = proof === 'photo';
  const valid = title.trim().length > 0 && title.trim().length <= 80 && !duplicate && (proof !== 'gps' || !!(place?.lat ?? picked));
  const description = [details.trim(), ...goals.split('\n').map(g => g.trim()).filter(Boolean).map(g => '□ ' + g)].filter(Boolean).join('\n');

  async function save() {
    if (!valid || busy) return;
    setBusy(true);
    try {
      let where = placeKey;
      if (!where && picked) {
        where = await game.saveSpot(picked);
        if (!where) return;
      }
      const draft = { name: title.trim(), category: kind, proof, saved_id: where, day: day || null, description };
      if (proposing) {
        if (await game.propose(to!, draft)) { clearDrafts(key); if (game.picking) game.stopPick(); game.open({ type: 'home' }, 'peek'); }
        return;
      }
      const shared = (data.schema ?? 0) >= 4;
      const result = await ready!.act('quest_create', { ...draft, kind: 'SUB', priority: 3, reward: 100, menu: null, activity: null,
        budget: null, budget_currency: null,
        ...(shared ? { target: audience, assignees: [], together: audience !== 'me' && together && mates.length > 0 } : {}) });
      if (!result?.id) return;
      clearDrafts(key);
      game.questAdded(result.id, draft.name);
    } finally { setBusy(false); }
  }

  return <>
    {proposing && <Card tone="pink">
      <P bold>{member(data, to!)}님에게 제안해요</P>
      <P soft>수락하면 두 사람의 공동 퀘스트가 돼요. 수락하기 전에는 아무에게도 배정되지 않아요.</P>
    </Card>}
    <View accessibilityRole="radiogroup" accessibilityLabel="퀘스트 종류" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
      {quickKinds.map(k => {
        const on = kind === k.id;
        return <Pressable key={k.id} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={k.label}
          onPress={() => setKind(k.id)} style={{ width: '31%', flexGrow: 1, minHeight: 64, borderRadius: radius.lg, alignItems: 'center',
            justifyContent: 'center', gap: 4, borderWidth: on ? 2 : 1, borderColor: on ? color.primary : color.line,
            backgroundColor: on ? color.primarySoft : color.surface }}>
          <Icon name={k.icon} size={22} color={on ? color.primaryInk : color.text} active={on} />
          <Text style={{ color: on ? color.primaryInk : color.text, fontSize: 12, fontWeight: '800' }}>{k.label}</Text>
        </Pressable>;
      })}
    </View>
    <Input label="퀘스트 이름" value={title} maxLength={80} placeholder="예: 강가 벤치에서 쉬어가기"
      onChangeText={text => { setTitle(text); setEdited(true); }} />
    {duplicate && <Card tone="butter">
      <P bold>이미 같은 퀘스트가 있어요</P>
      <P soft>{`‘${duplicate.name}’ · ${phases[phaseOf(duplicate, data.visits)].label}`}</P>
      <Btn small tone="plain" label="그 퀘스트 보기" onPress={() => game.showQuest(duplicate.id)} />
    </Card>}
    <View style={{ gap: 6, backgroundColor: color.surface, borderRadius: radius.lg, padding: spacing.md }}>
      <Line icon="pin" label="장소" value={place ? placeName(data, place.id) : picked ? picked.name : '장소 없음'} />
      <Line icon="users" label="참여자" value={proposing ? `나 · ${member(data, to!)} (함께)`
        : audience === 'me' ? '나만' : mates.length ? `나 · ${mates.map(m => member(data, m.user_id)).join(', ')}${together ? ' (모두 각자 완료)' : ''}` : '나'} />
      <Line icon="check" label="완료 방식" value={photoRequired ? '사진을 올리면 완료' : finishLine(kind, !!(place?.lat != null || picked))} />
      <Line icon="star" label="보상" value="+100 XP" />
    </View>
    {!place && !picked && !proposing && <Btn small tone="mint" icon="map" label="지도에서 장소 고르기" onPress={() => game.startPick('quest')} />}
    {!place && !picked && data.places.length > 0 && <Section title="장소 고르기 (선택)">
      <Row>{data.places.slice(-8).reverse().map(p => <Chip key={p.id} icon={categories[p.category].icon} label={placeName(data, p.id)}
        active={placeId === p.id} onPress={() => { setPlaceId(placeId === p.id ? null : p.id);
          if (!edited) setTitle(quickTitle(kind, placeId === p.id ? null : { name: p.label || p.name || '', category: p.category })); }} />)}</Row>
    </Section>}

    <Pressable accessibilityRole="button" accessibilityState={{ expanded: more }} onPress={() => setMore(!more)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 }}>
      <Icon name={more ? 'up' : 'down'} size={16} color={color.muted} />
      <Text style={{ color: color.muted, ...type.label }}>더 설정하기 · 날짜, 설명, 수행 대상, 완료 조건</Text>
    </Pressable>
    {more && <>
      <Section title="날짜">
        <Row>
          <Chip label="언제든" active={!day} onPress={() => setDay('')} />
          {tripDays(trip.start_date, trip.end_date).map((d, i) => <Chip key={d} label={`Day ${i + 1} · ${d.slice(5).replace('-', '/')}`}
            active={day === d} onPress={() => setDay(d)} />)}
        </Row>
      </Section>
      <Input label="상세 설명" value={details} maxLength={1000} multiline onChangeText={setDetails} placeholder="예: 줄이 길면 오픈 시간에 맞춰 가기" />
      <Input label="세부 목표 (한 줄에 하나)" value={goals} maxLength={800} multiline onChangeText={setGoals} placeholder={'예: 같은 포즈 하기\n야경 배경으로 한 장 더'} />
      {!proposing && mates.length > 0 && <Section title="수행 대상 · 공개 범위">
        <Row>
          <Chip icon="users" label="모두" active={audience === 'all'} onPress={() => setAudience('all')} />
          <Chip label="나만 (나만의 퀘스트)" active={audience === 'me'} onPress={() => setAudience('me')} />
        </Row>
        <P soft>퀘스트는 이 여행의 메이트에게만 보여요. 친구에게는 보이지 않아요.</P>
      </Section>}
      <Section title="완료 조건">
        <Row>{proofs.map(p => <Chip key={p.id} label={p.label} active={proof === p.id} onPress={() => setProof(p.id)} />)}</Row>
        <Chip icon="camera" label={photoRequired ? '사진 필수' : '사진 필수로 하기'} active={photoRequired} onPress={() => setProof(photoRequired ? 'auto' : 'photo')} />
        <P soft>{proofs.find(p => p.id === proof)?.hint}</P>
      </Section>
    </>}
    <Row>
      <View ref={anchor('sheet:quest-save')} collapsable={false} style={{ flexGrow: 1, flexDirection: 'row' }}>
        <Btn grow label={proposing ? '제안 보내기' : '퀘스트 만들기'} icon={proposing ? 'share' : 'check'} disabled={busy || !valid} onPress={() => void save()} /></View>
      <Btn tone="plain" label="취소" onPress={game.back} />
    </Row>
    {!proposing && mates.length > 0 && <Btn small tone="lilac" icon="share" label={`${mates.length === 1 ? member(data, mates[0]!.user_id) + '님' : '메이트'}에게 제안하기`}
      disabled={busy || !valid} onPress={() => game.open({ type: 'quest-quick', saved: placeKey ?? undefined, picked, kind, name: title,
        to: mates[0]!.user_id }, 'half')} />}
  </>;
}

function Line({ icon, label, value }: { icon: string; label: string; value: string }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 24 }}>
    <Icon name={icon} size={15} color={color.muted} />
    <Text style={{ color: color.muted, ...type.caption, width: 58 }}>{label}</Text>
    <Text numberOfLines={2} style={{ flex: 1, color: color.text, ...type.label }}>{value}</Text>
  </View>;
}
