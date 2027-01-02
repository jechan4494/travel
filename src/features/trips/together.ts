// Whether the people who travel together are really on the same trip. Places, stays, plans and quests are shared with the
// members of one trip only, so two trips with the same name look like "nothing of theirs shows up". Pure: tested by Node.
import type { Item, Saved, Snapshot } from '../../types/adventure';
import { phaseOf, tripToday, type Trip } from './model';

export type Crew = { trip: Trip; /** The others on it. */ mates: string[]; data: Snapshot };
export type Advice<I> = { kind: 'invited'; key: string; invitation: I } | { kind: 'elsewhere'; key: string; crew: Crew }
  | { kind: 'alone'; key: string } | null;

/** Trips still to come or under way: the others are kept as memories. */
export const ahead = (t: Trip) => ['ACTIVE', 'PLANNING'].includes(phaseOf(t, tripToday(t)));

/** What to say, the most useful first: an invitation waits, we are together on another trip, or nobody was invited here. */
export function advise<I extends { id: string }>({ trip, mates, crews, invitations, friends, closed }: {
  trip: Trip | undefined; /** Others on the trip on screen. */ mates: number; /** My other trips. */ crews: Crew[];
  invitations: I[]; friends: number; closed: string[] }): Advice<I> {
  const open = <A extends { key: string }>(a: A) => closed.includes(a.key) ? null : a;
  for (const invitation of invitations) {
    const said = open({ kind: 'invited' as const, key: 'invited:' + invitation.id, invitation });
    if (said) return said;
  }
  if (!trip || mates > 0 || !ahead(trip)) return null;
  const crew = sharedFirst(crews);
  if (crew) return open({ kind: 'elsewhere' as const, key: 'elsewhere:' + trip.id + ':' + crew.trip.id, crew });
  return friends > 0 && trip.relation !== 'solo' ? open({ kind: 'alone' as const, key: 'alone:' + trip.id }) : null;
}

/** The trip with mates to open: the one under way, else the next one. */
export function sharedFirst(crews: Crew[]) {
  const shared = crews.filter(c => c.mates.length && ahead(c.trip));
  return shared.find(c => phaseOf(c.trip, tripToday(c.trip)) === 'ACTIVE') ?? [...shared].sort((a, b) => a.trip.start_date.localeCompare(b.trip.start_date))[0] ?? null;
}

const near = (a: Saved, b: Saved) => a.lat != null && b.lat != null && Math.abs(a.lat - b.lat) < 0.0004 && Math.abs(a.lng! - b.lng!) < 0.0005;
const called = (p: Saved) => (p.label || p.name || '').trim();
/** The same place on the other trip, if it is there already. */
export const twin = (p: Saved, there: Saved[]) => there.find(q => p.osm_ref && p.osm_ref === q.osm_ref || called(p) === called(q) && near(p, q));
/** My places on one trip that the other does not have. A place without a position cannot be put on a map. */
export const missing = (from: Saved[], there: Saved[]) => from.filter(p => p.lat != null && p.lng != null && !!called(p) && !twin(p, there));
/** Stops whose day the other trip has too, and which nobody hid. */
export const movable = (items: Item[], to: Pick<Trip, 'start_date' | 'end_date'>) => items.filter(i => !i.owner_id && i.day >= to.start_date && i.day <= to.end_date);
