// What happened on the trip since this person last looked, read from the trip itself. Realtime only says "something
// changed"; the same comparison runs after a push, a poll, a lost connection and a restart, so nothing is missed and
// nothing is said twice. Only what the server let this member read can become an event. Pure: tested without a server.
import type { Quest, Snapshot } from '../../types/adventure';
import { member } from '../../types/adventure';
import type { TripEvent } from './kinds';

/** Written in a quest's `activity`, so every member's phone knows it began as a surprise. */
export const SURPRISE = '돌발 퀘스트', FOUND = '숨겨진 퀘스트';

/** The little that has to be remembered to see a change later. */
export type Seen = { v: 1; phase: string; /** Newest activity seen. */ activity: string; members: string[]; places: string[]; wishes: string[];
  /** Status and who did their part. */ quests: Record<string, string> };

const mark = (q: Quest) => q.status + '|' + [...q.done_by ?? []].sort().join(',');
export const look = (data: Snapshot, phase: string): Seen => ({ v: 1, phase,
  activity: data.activity.reduce((max, a) => a.created_at > max ? a.created_at : max, ''),
  members: data.members.map(m => m.user_id), places: data.places.map(p => p.id), wishes: data.places.filter(p => p.favorite).map(p => p.id),
  quests: Object.fromEntries(data.quests.filter(q => !q.waiting).map(q => [q.id, mark(q)])) });

export type Ask = { me: string; phase: string; today: string; now: number;
  trip: { id: string; name: string; start_date: string };
  /** Was this change of a quest made on this phone just now? It had its own answer already. */
  own: (what: string) => boolean };

const crew = (q: Quest, everyone: string[]) => q.crew?.length ? q.crew : q.audience === 'me' && q.created_by ? [q.created_by]
  : q.audience === 'members' && q.assignees?.length ? q.assignees : everyone;

export function changes(seen: Seen | null, data: Snapshot, { me, phase, today, now, trip, own }: Ask): TripEvent[] {
  const out: TripEvent[] = [];
  const started = () => out.push({ key: 'start:' + trip.id, kind: 'trip_start', at: now, scope: 'crew', title: '여행이 시작됐어요!',
    lines: [trip.name, data.members.length > 1 ? data.members.map(m => member(data, m.user_id)).join(' · ') + ', 이제 출발!' : '오늘의 첫 발걸음을 떼 볼까요?'],
    who: data.members.map(m => m.user_id) });
  if (!seen) {
    // The first look only marks where we are, except on the very first day.
    if (phase === 'ACTIVE' && today === trip.start_date) started();
    return out;
  }
  if (seen.phase === 'PLANNING' && phase === 'ACTIVE') started();
  if ((seen.phase === 'PLANNING' || seen.phase === 'ACTIVE') && phase === 'COMPLETED') {
    const done = data.quests.filter(q => q.status === 'COMPLETED').length, places = new Set(data.visits.filter(v => !v.simulated).map(v => v.saved_id)).size;
    out.push({ key: 'end:' + trip.id, kind: 'trip_end', at: now, scope: 'crew', title: '여행을 무사히 마쳤어요', who: data.members.map(m => m.user_id),
      lines: [trip.name, `다녀온 곳 ${places} · 완료한 퀘스트 ${done} · 사진 ${data.photos.length}`], target: { type: 'panel', panel: 'memories' }, action: '추억 보기' });
  }

  const everyone = data.members.map(m => m.user_id), name = (id: string) => member(data, id);
  const isMate = (id: string | null | undefined): id is string => !!id && id !== me;
  const fresh = data.activity.filter(a => a.created_at > seen.activity).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const byMates = fresh.filter(a => isMate(a.user_id));
  const place = (id: string | null | undefined) => data.places.find(p => p.id === id);
  const label = (id: string | null | undefined) => { const p = place(id); return p ? p.label || p.name || '저장한 곳' : ''; };
  const spot = (id: string | null | undefined): Pick<TripEvent, 'point'> => { const p = place(id); return p && p.lat != null && p.lng != null ? { point: [p.lng, p.lat] } : {}; };
  const when = (action: string, user?: string) => { const a = byMates.findLast(x => x.action === action && (!user || x.user_id === user)); return a ? Math.min(now, Date.parse(a.created_at)) : now; };

  for (const id of everyone) if (isMate(id) && !seen.members.includes(id)) {
    const joined = byMates.findLast(a => a.action === 'join' && a.user_id === id);
    out.push({ key: `join:${id}:${joined?.id ?? ''}`, kind: 'mate_join', at: when('join', id), scope: 'crew', title: `${name(id)}님이 합류했어요!`,
      body: '이제 같은 지도에서 함께 여행해요', who: [id, me], target: { type: 'person', id }, action: '인사하러 가기' });
  }

  const told = new Set<string>();
  // The record or arrival that finished a quest is part of that story, not one of its own.
  const proof = (by: string[]) => data.activity.filter(a => by.includes(a.user_id) && (a.action === 'record' || a.action === 'visit') && now - Date.parse(a.created_at) < 120_000).map(a => 'act:' + a.id);
  for (const p of data.places) {
    const isNew = !seen.places.includes(p.id), wished = p.favorite && !seen.wishes.includes(p.id);
    // Who marked an older place is only known from what mates just did.
    const by = isNew ? p.created_by : p.updated_by ?? p.created_by;
    if (!isMate(by) || !(isNew || wished && byMates.some(a => ['place', 'place_plan', 'spot'].includes(a.action)))) continue;
    told.add('spot').add('place_plan');
    out.push({ key: (isNew ? 'place:' : 'wish:') + p.id, kind: 'discover', at: when('spot'), scope: 'mate', who: [by], ...spot(p.id),
      title: p.category === 'stay' ? `${name(by)}님이 묵을곳을 골랐어요` : p.favorite ? `${name(by)}님이 가고 싶은 곳을 골랐어요` : `${name(by)}님이 새로운 장소를 발견했어요`,
      body: label(p.id), target: { type: 'place', id: p.id } });
  }

  for (const q of data.quests) {
    if (q.waiting) continue;
    const before = seen.quests[q.id], after = mark(q);
    if (before === after) continue;
    const was = before?.split('|')[0], target = { type: 'quest' as const, id: q.id }, where = spot(q.saved_id);
    const parts = before?.split('|')[1]?.split(',') ?? [], people = crew(q, everyone);
    const doer = byMates.findLast(a => a.action === 'quest_status')?.user_id;
    if (q.status === 'COMPLETED') {
      if (was === 'COMPLETED') continue;
      if (q.together && people.length > 1 && people.includes(me)) {
        // The one who finished it last celebrated at the button already.
        if (!own('coop:' + q.id)) out.push({ key: `coop:${q.id}:${q.revision}`, kind: 'coop_done', at: when('quest_done'), scope: 'crew', title: '함께 해냈어요!', covers: proof(people.filter(isMate)),
          lines: [q.name, people.map(name).join(' · ') + ' 모두 완료'], who: people.filter(id => everyone.includes(id)), target, ...where });
        told.add('record').add('visit').add('quest_done');
        continue;
      }
      if (own(`quest_status:${q.id}:COMPLETED`) || own('coop:' + q.id)) continue;
      const by = [...q.done_by ?? []].reverse().find(isMate) ?? doer;
      // Nobody else did anything: I finished it myself, on another phone or while offline.
      if (!by) continue;
      told.add('record').add('visit');
      out.push({ key: `done:${q.id}:${q.revision}`, kind: 'mate_done', at: when('quest_status'), scope: 'mate', title: `${name(by)}님이 퀘스트를 완료했어요`, body: q.name, who: [by], covers: proof([by]), target, ...where });
      continue;
    }
    const finished = (q.done_by ?? []).filter(id => isMate(id) && !parts.includes(id));
    if (before !== undefined && finished.length) {
      told.add('record').add('visit');
      const left = people.filter(id => !(q.done_by ?? []).includes(id));
      out.push({ key: `part:${q.id}:${finished.join(',')}:${q.revision}`, kind: 'mate_part', at: when('quest_done'), scope: 'mate', who: finished, covers: proof(finished), target, ...where,
        title: `${finished.map(name).join(', ')}님이 자기 몫을 끝냈어요`, body: left.length === 1 && left[0] === me ? `${q.name} · 이제 나만 남았어요` : q.name });
    } else if (before === undefined) {
      if (!isMate(q.created_by)) continue;
      const surprise = q.activity === SURPRISE || q.activity === FOUND;
      out.push({ key: 'new:' + q.id, kind: surprise ? 'mate_accept' : 'mate_new', at: when('quest_create', q.created_by), scope: 'mate', who: [q.created_by], target, ...where,
        // A quest made by accepting a suggestion is told by the answer, which arrives right behind it.
        readyAt: now + 2500, title: surprise ? `${name(q.created_by)}님이 ${q.activity}를 수락했어요` : `${name(q.created_by)}님의 새 퀘스트`, body: q.name });
    } else if (q.status === 'IN_PROGRESS' && was !== 'IN_PROGRESS' && doer && !own(`quest_status:${q.id}:IN_PROGRESS`)) {
      out.push({ key: `go:${q.id}:${q.revision}`, kind: 'mate_accept', at: when('quest_status'), scope: 'mate', who: [doer], target, ...where,
        title: `${name(doer)}님이 퀘스트를 시작했어요`, body: q.name });
    }
  }

  // The rest of what mates did, the latest of each sort.
  const notes: Record<string, string> = { record: '새 추억을 기록했어요', visit: '장소에 도착했어요', place_plan: '장소 계획을 바꿨어요', schedule: '일정을 추가했어요', leave: '여행에서 나갔어요' };
  for (const action of Object.keys(notes)) {
    if (told.has(action)) continue;
    const a = byMates.findLast(x => x.action === action);
    if (!a) continue;
    const visit = action === 'visit' ? data.visits.filter(v => v.user_id === a.user_id).sort((x, y) => y.created_at.localeCompare(x.created_at))[0] : undefined;
    const record = action === 'record' ? data.experiences.filter(e => e.user_id === a.user_id).sort((x, y) => y.created_at.localeCompare(x.created_at))[0] : undefined;
    out.push({ key: 'act:' + a.id, kind: 'mate_note', readyAt: now + 2500, at: Math.min(now, Date.parse(a.created_at)), scope: 'mate', who: everyone.includes(a.user_id) ? [a.user_id] : [], ...spot(visit?.saved_id ?? record?.saved_id),
      title: `${name(a.user_id)}님이 ${notes[action]}`, body: visit ? label(visit.saved_id) || undefined : record?.title || undefined,
      target: visit ? { type: 'place', id: visit.saved_id } : { type: 'panel', panel: action === 'record' ? 'memories' : 'trip' } });
  }
  return out;
}

/** My suggestions that were answered. Read from the suggestions themselves, so an answer given while I was offline counts too. */
export function answers(list: { id: string; from_user: string; to_user: string; status: string; quest_id: string | null; answered_at: string | null; draft: { name: string } }[],
  me: string, name: (id: string) => string): TripEvent[] {
  return list.filter(p => p.from_user === me && p.answered_at && (p.status === 'accepted' || p.status === 'declined')).map(p => p.status === 'accepted'
    ? { key: 'yes:' + p.id, kind: 'mate_accept', at: Date.parse(p.answered_at!), scope: 'mate', who: [p.to_user], title: `${name(p.to_user)}님이 제안을 수락했어요!`, body: p.draft.name,
      say: '좋아, 같이 하자!', ...(p.quest_id ? { target: { type: 'quest' as const, id: p.quest_id }, covers: ['new:' + p.quest_id] } : {}) }
    : { key: 'no:' + p.id, kind: 'mate_note', at: Date.parse(p.answered_at!), scope: 'mate', who: [], title: `${name(p.to_user)}님이 이 제안은 다음으로 미뤘어요`, body: p.draft.name,
      target: { type: 'panel', panel: 'quests' } });
}

/** Answers to my "여기 어때?". */
export function askAnswers(list: { id: string; saved_id: string; from_user: string; answers: { user_id: string; yes: boolean; created_at: string }[] }[],
  me: string, name: (id: string) => string, place: (id: string) => string): TripEvent[] {
  return list.filter(a => a.from_user === me).flatMap(a => a.answers.map((r): TripEvent => ({ key: `ask:${a.id}:${r.user_id}:${r.yes}`,
    kind: r.yes ? 'mate_accept' : 'mate_note', at: Date.parse(r.created_at), scope: 'mate', who: r.yes ? [r.user_id] : [], body: place(a.saved_id),
    title: r.yes ? `${name(r.user_id)}님이 좋대요! 들를 곳에 추가했어요` : `${name(r.user_id)}님은 이번에는 글쎄래요`,
    target: { type: 'place', id: a.saved_id }, ...(r.yes ? { say: '좋아, 들르자!' } : {}) })));
}
