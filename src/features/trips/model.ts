export type Draft = {
  name: string;
  country: string;
  city: string;
  start_date: string;
  end_date: string;
  timezone: string;
  /** Who the trip is with and a short description (202612240001); optional for older servers. */
  relation?: TripRelation | null;
  description?: string | null;
};
export type TripRelation = 'couple' | 'friends' | 'family' | 'solo' | 'other';
export type TripStatus = 'PLANNING' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
export type Trip = Draft & { id: string; owner_id: string; revision: number; status?: TripStatus; cover_path?: string | null };

/** What the trip is now, the same rule as public.trip_phase: ended or cancelled stays; dates move the rest. */
export function phaseOf(trip: Pick<Trip, 'status' | 'start_date' | 'end_date' | 'timezone'>, today = tripToday(trip)): TripStatus {
  if (trip.status === 'COMPLETED' || trip.status === 'CANCELLED') return trip.status;
  if (today > trip.end_date) return 'COMPLETED';
  if (trip.status === 'ACTIVE' || today >= trip.start_date) return 'ACTIVE';
  return 'PLANNING';
}
export const phaseLabels: Record<TripStatus, string> = { PLANNING: '계획 중', ACTIVE: '여행 중', COMPLETED: '완료', CANCELLED: '취소됨' };

export function validDate(value: string) {
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.valueOf()) && date.toISOString().startsWith(value);
}

export function localDate(now = new Date()) {
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0')].join('-');
}

/** `startedOn`: the saved start date of a trip being edited; keeping it is fine even if it has passed. */
export function validate(draft: Draft, today = localDate(), startedOn?: string) {
  for (const value of [draft.name, draft.country, draft.city]) {
    if (!value.trim() || value.trim().length > 80) return '여행명, 국가, 도시를 각각 1~80자로 입력하세요.';
  }
  if (!validDate(draft.start_date) || !validDate(draft.end_date)) return '실제 날짜를 YYYY-MM-DD로 입력하세요.';
  if (draft.start_date < today && draft.start_date !== startedOn) return '여행 시작일은 오늘 또는 이후 날짜로 선택하세요.';
  if (draft.start_date > draft.end_date) return '종료일은 시작일보다 빠를 수 없어요.';
  if (draft.description && draft.description.length > 500) return '설명은 500자까지 쓸 수 있어요.';
  try {
    if (!/^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+)*$/.test(draft.timezone)) throw Error();
    new Intl.DateTimeFormat('en', { timeZone: draft.timezone });
  } catch {
    return '올바른 IANA 시간대를 입력하세요.';
  }
  return null;
}

/** Today's date (YYYY-MM-DD) in the trip's own time zone. */
export function tripToday(trip: Pick<Draft, 'timezone'>, now = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat('en', { timeZone: trip.timezone, year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(now);
    return ['year', 'month', 'day'].map(key => parts.find(p => p.type === key)?.value).join('-');
  } catch {
    return localDate(now);
  }
}

/** "Day 2/4" during the trip, "D-3" before it, "여행 끝" after. */
export function tripDay(trip: Pick<Draft, 'timezone' | 'start_date' | 'end_date'>, now = new Date()) {
  const day = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000;
  const today = day(tripToday(trip, now));
  const start = day(trip.start_date);
  const end = day(trip.end_date);
  if (today < start) return `D-${start - today}`;
  if (today > end) return '여행 끝';
  return `Day ${today - start + 1}/${end - start + 1}`;
}

export function status(trip: Draft, now = new Date()) {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat('en', {
      timeZone: trip.timezone, year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(now);
  } catch (error) {
    if (error instanceof RangeError) return '시간대 확인 필요';
    throw error;
  }
  const today = ['year', 'month', 'day'].map((key) => parts.find(p => p.type === key)?.value).join('-');
  return today < trip.start_date ? '예정' : today > trip.end_date ? '종료' : '진행 중';
}

/**
 * The trip to open when this device has no choice of its own (a new phone, a reinstall, another browser): the one under
 * way, else the next one, else the last one that ended. Opening the oldest trip put two people of the same trip on
 * different maps, where neither saw the other's quests. `trips` are in order of their start.
 */
export function defaultTrip<T extends Pick<Trip, 'status' | 'start_date' | 'end_date' | 'timezone'>>(trips: T[], today: (trip: T) => string = tripToday) {
  return trips.find(t => phaseOf(t, today(t)) === 'ACTIVE') ?? trips.find(t => phaseOf(t, today(t)) === 'PLANNING') ?? trips.at(-1);
}
