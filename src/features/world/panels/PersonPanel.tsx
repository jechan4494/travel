import { View } from 'react-native';
import { Text } from '@/components/Text';
import { relationLabel } from '@/features/social/api';
import { color, radius, spacing, type } from '@/theme/tokens';
import { member } from '@/types/adventure';
import { CharacterSprite } from '../CharacterSprite';
import { avatarOf } from '../characters';
import { useGame } from '../game';
import { toneColor, useMates } from '../LocationChip';
import { metres } from '../motion';
import { distanceLabel, isOpen, phaseOf } from '../quests';
import { Btn, Card, P, Row } from '../ui';

/** A traveller tapped on the map: bigger character, name, distance, last update, what they are doing. */
/**
 * Things to do with a mate, one tap each: ask them along, suggest a quest, take a photo together, or ask to join a
 * quest they are on. A suggestion assigns nothing until they accept.
 */
export function ProposeHint({ id }: { id: string }) {
  const game = useGame();
  const ready = game.ready;
  if (!ready || id === game.me || !ready.data.members.some(m => m.user_id === id)) return null;
  const { data } = ready;
  const name = member(data, id);
  const goal = game.tracked ? data.quests.find(q => q.id === game.tracked) : undefined;
  const place = goal?.saved_id ? game.savedPlace(goal.saved_id) : undefined;
  const theirs = data.quests.filter(q => isOpen(phaseOf(q, data.visits)) && (q.crew ?? []).includes(id) && !(q.crew ?? []).includes(game.me));
  const waiting = game.proposals.filter(p => p.status === 'pending' && p.from_user === game.me && p.to_user === id);
  return <>
    <Row>
      <Btn grow small icon="navigate" label="같이 갈래?" onPress={() => place
        ? void game.propose(id, { name: `${place.label || place.name}에 같이 가기`, category: 'visit', saved_id: place.id })
        : game.open({ type: 'quest-quick', kind: 'visit', to: id }, 'half')} />
      <Btn grow small tone="lilac" icon="share" label="퀘스트 제안하기" onPress={() => game.open({ type: 'quest-quick', to: id }, 'half')} />
    </Row>
    <Row>
      <Btn grow small tone="plain" icon="camera" label="함께 사진 찍기" onPress={() => game.open({ type: 'quest-quick', kind: 'photo', to: id,
        name: `${name}와 함께 사진 찍기` }, 'half')} />
      <Btn grow small tone="plain" icon="list" label={`${name}의 퀘스트`} onPress={() => game.setTab('quests')} />
    </Row>
    {theirs.slice(0, 3).map(q => <Btn key={q.id} small tone="plain" icon="users" label={`‘${q.name}’ 같이 하자고 하기`}
      onPress={() => void game.propose(id, { name: q.name, category: q.category ?? 'free', saved_id: q.saved_id, day: q.due })} />)}
    {waiting.length > 0 && <P soft>답을 기다리는 제안 {waiting.length}개: {waiting.map(w => w.draft.name).join(', ')}</P>}
  </>;
}

export function PersonPanel({ id }: { id: string }) {
  const game = useGame();
  const mate = useMates().find(m => m.id === id);
  const ready = game.ready;
  const actor = game.stage.get(id);
  if (!ready) return null;
  const { data } = ready;
  const person = data.members.find(m => m.user_id === id);
  if (!person) return <P soft>이 여행을 떠난 사람이에요.</P>;
  const look = avatarOf(person);
  const mine = game.stage.get(game.me);
  const self = id === game.me;
  const live = game.partners.includes(id);
  const spot = game.spots.find(s => s.user_id === id);
  const shown = live || (self && game.live) || !!spot;
  const away = !self && shown && actor && mine ? metres(actor.point, mine.point) : null;
  const doing = data.quests.filter(q => isOpen(phaseOf(q, data.visits)) && (q.crew ?? []).includes(id) && !(q.done_by ?? []).includes(id));
  return <>
    <View style={{ alignItems: 'center', backgroundColor: color.accentSoft, borderRadius: radius.xl, padding: spacing.md }}>
      <CharacterSprite who={look.model} look={look.look} action={live ? 'walk' : 'idle'} facing="front" scale={1.1} />
      <Text style={{ color: color.text, ...type.display }}>{self ? '나' : member(data, id)}</Text>
      {!self && person.relation && <Text style={{ color: color.muted, ...type.label }}>내 {relationLabel(person.relation)}</Text>}
    </View>
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: self ? toneColor[game.location.tone] : mate?.tone === 'live' ? toneColor.on : mate?.tone === 'last' ? toneColor.wait : toneColor.off }} />
        <P bold>{self ? game.location.label : game.phase === 'ACTIVE' ? mate?.label ?? '' : '여행이 시작되면 위치를 볼 수 있어요'}{away != null ? ` · 나와 ${distanceLabel(away)}` : ''}</P></View>
      {self ? <P soft>{game.location.reason}</P> : game.phase === 'ACTIVE' && mate?.tone === 'none' && game.where !== 'together'
        && <P soft>지도의 자리는 실제 위치가 아니에요. {member(data, id)}님이 위치 공유를 켜면 움직여요.</P>}
      {doing.length > 0 && <P soft>진행 중인 퀘스트: {doing.slice(0, 3).map(q => q.name).join(', ')}</P>}
    </Card>
    {self && <Btn tone="mint" icon="locate" label="위치 공유 설정" onPress={() => game.open({ type: 'location' }, 'half')} />}
    {!self && shown && actor && <Row>
      <Btn small tone="plain" icon="locate" label="지도에서 보기" onPress={() => game.focus(actor.point, 17)} />
      {!self && <Btn small tone="mint" icon="navigate" label="길찾기" onPress={() => void game.headTo({ name: member(data, id),
        lat: actor.point[1], lng: actor.point[0] })} />}
    </Row>}
  </>;
}
