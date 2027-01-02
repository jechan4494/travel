// Reading the questions about places. Pure: tested without a server.
import type { Ask } from './ask-api';

/** The question to show on a place: the open one, else the latest that was answered. */
export const askOf = (asks: Ask[] | null | undefined, saved: string | undefined) => {
  const mine = (asks ?? []).filter(a => a.saved_id === saved);
  return mine.find(a => a.status === 'open') ?? mine.at(-1);
};
/** Questions from mates that wait for my answer, oldest first. */
export const waitingFor = (asks: Ask[] | null | undefined, me: string) =>
  (asks ?? []).filter(a => a.status === 'open' && a.from_user !== me && !a.answers.some(r => r.user_id === me));
/** "혜지님", "혜지님과 민수님", "메이트 3명". */
export const namesOf = (names: string[]) => names.length > 2 ? `메이트 ${names.length}명` : names.map(n => n + '님').join('과 ');
/** What is on screen and needs no notice: the place whose talk is open, and whether the map shows the card that asks. */
export const chat: { open: string | null; card: boolean } = { open: null, card: false };
