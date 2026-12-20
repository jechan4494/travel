// Couple challenges (도전 과제) computed from the shared snapshot. They are milestones,
// not XP: experience only comes from the server ledger, where each quest completion and
// each real visit can be credited once, so retries and repeated taps never double it.
import type { Snapshot } from '../../types/adventure';

export type Challenge = { id: string; name: string; detail: string; icon: string; value: number; goal: number; done: boolean };

type Data = Pick<Snapshot, 'members' | 'quests' | 'places' | 'visits' | 'experiences' | 'photos'>;
type TripLike = { city: string; timezone: string };

const NIGHT = /야경|밤|전망|夜景|night/i;

function localHour(iso: string, timezone: string) {
  try {
    const text = new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', hourCycle: 'h23' }).format(new Date(iso));
    return Number(text.replace(/\D/g, ''));
  } catch {
    return new Date(iso).getHours();
  }
}

export function challenges(data: Data, trip: TripLike): Challenge[] {
  const real = data.visits.filter(v => !v.simulated);
  const done = data.quests.filter(q => q.status === 'COMPLETED');
  const placeOf = (id: string | null | undefined) => data.places.find(p => p.id === id);
  const eats = new Set([
    ...real.map(v => v.saved_id).filter(id => ['food', 'cafe'].includes(placeOf(id)?.category ?? '')),
    ...data.experiences.filter(e => e.kind === 'food' && e.saved_id).map(e => e.saved_id!),
  ]).size;
  const byDay = new Map<string, { all: number; done: number }>();
  for (const q of data.quests) {
    if (!q.due || q.status === 'SKIPPED') continue;
    const row = byDay.get(q.due) ?? { all: 0, done: 0 };
    row.all++;
    if (q.status === 'COMPLETED') row.done++;
    byDay.set(q.due, row);
  }
  const perfectDays = [...byDay.values()].filter(d => d.all > 0 && d.all === d.done).length;
  const night = done.some(q => NIGHT.test(q.name + ' ' + (q.activity ?? '') + ' ' + (q.description ?? '')))
    || data.experiences.some(e => (e.kind === 'sight' && localHour(e.visited_at, trip.timezone) >= 18)
      || NIGHT.test((e.title ?? '') + ' ' + (e.activity ?? '') + ' ' + (e.body ?? '')));
  const together = data.members.length > 1;
  const c = (id: string, name: string, detail: string, icon: string, value: number, goal: number): Challenge =>
    ({ id, name, detail, icon, value: Math.min(value, goal), goal, done: value >= goal });
  return [
    c('first-trip', '우리의 첫 번째 여행', together ? '둘이 함께 퀘스트 하나 완료' : '파트너를 초대하고 퀘스트 하나 완료',
      'heart', together ? Math.min(1, done.length) : 0, 1),
    c('first-step', `${trip.city} 첫 발자국`, '실제로 방문한 첫 장소', 'pin', Math.min(1, real.length), 1),
    c('foodie', '맛집 5곳 방문', '음식점·카페 방문 또는 음식 기록', 'food', eats, 5),
    c('photos', '커플 사진 10장', '여행에 올린 사진', 'camera', data.photos.length, 10),
    c('perfect-day', '하루 퀘스트 모두 달성', '날짜를 정한 퀘스트를 그날 모두 완료', 'sun', perfectDays, 1),
    c('night-view', '야경 명소 방문', '야경 퀘스트 완료 또는 저녁 관광 기록', 'moon', night ? 1 : 0, 1),
  ];
}
