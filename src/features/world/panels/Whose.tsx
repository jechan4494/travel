import { member, type Quest, type Snapshot } from '@/types/adventure';
import { useGame } from '../game';
import { crewOf } from '../quests';
import { Pill } from '../ui';

/** Whose quest it is, in a word and a colour: ours, mine, or the people it was given to. */
export function Whose({ quest }: { quest: Quest }) {
  const game = useGame();
  const data = game.ready!.data;
  if (quest.audience === 'me') return <Pill icon="user" tone="primary" label={!quest.created_by || quest.created_by === game.me ? '나만' : `${member(data, quest.created_by)}만`} />;
  if (quest.audience !== 'members') return <Pill icon="users" tone="secondary" label="함께" />;
  const crew = crewOf(quest, data.members.map(m => m.user_id));
  return <Pill icon={crew.length > 1 ? 'users' : 'user'} tone={crew.includes(game.me) ? 'accent' : 'muted'}
    label={crew.length > 1 ? `${crew.length}명` : crew[0] === game.me ? '내 담당' : `${member(data, crew[0] ?? '')} 담당`} />;
}

/** Who made it and who does it, in one line. */
export function peopleLine(quest: Quest, data: Snapshot, me: string) {
  const name = (id: string) => id === me ? '나' : member(data, id);
  const crew = crewOf(quest, data.members.map(m => m.user_id));
  const done = quest.done_by ?? [];
  const who = quest.audience === 'me' ? '' : crew.length === data.members.length && !quest.together ? '모두 함께'
    : crew.map(id => name(id) + (quest.together && done.includes(id) ? ' ✓' : '')).join(', ');
  return [quest.created_by ? quest.created_by === me ? '내가 만듦' : `${name(quest.created_by)}님이 만듦` : '',
    who && `담당 ${who}`, quest.together && quest.audience !== 'me' ? `각자 완료 ${done.filter(id => crew.includes(id)).length}/${crew.length}` : ''].filter(Boolean).join(' · ');
}
