import { View } from 'react-native';
import { Text } from '@/components/Text';
import { relationLabel } from '@/features/social/api';
import { color, radius, spacing, type } from '@/theme/tokens';
import { member } from '@/types/adventure';
import { CharacterSprite } from '../CharacterSprite';
import { avatarOf } from '../characters';
import { useGame } from '../game';
import { ago } from '../locations';
import { metres } from '../motion';
import { distanceLabel, isOpen, phaseOf } from '../quests';
import { Btn, Card, P, Row } from '../ui';

/** A traveller tapped on the map: bigger character, name, distance, last update, what they are doing. */
export function PersonPanel({ id }: { id: string }) {
  const game = useGame();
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
      <P>{self ? (game.sharing ? '내 위치를 이 여행에 공유하는 중이에요.' : '내 위치는 공유하지 않고 있어요.')
        : live ? `실시간으로 움직이는 중${away != null ? ` · 나와 ${distanceLabel(away)}` : ''}`
        : spot ? `마지막 위치 ${ago(spot.at)}${away != null ? ` · 나와 ${distanceLabel(away)}` : ''}`
        : person.sharing ? '위치를 공유 중이지만 아직 신호가 오지 않았어요.' : '위치를 공유하지 않고 있어요. 지도의 자리는 실제 위치가 아니에요.'}</P>
      {doing.length > 0 && <P soft>진행 중인 퀘스트: {doing.slice(0, 3).map(q => q.name).join(', ')}</P>}
    </Card>
    {shown && actor && <Row>
      <Btn small tone="plain" icon="locate" label="지도에서 보기" onPress={() => game.focus(actor.point, 17)} />
      {!self && <Btn small tone="mint" icon="navigate" label="길찾기" onPress={() => void game.headTo({ name: member(data, id),
        lat: actor.point[1], lng: actor.point[0] })} />}
    </Row>}
  </>;
}
