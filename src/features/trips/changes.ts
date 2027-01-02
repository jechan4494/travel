import type { Command, Mine, Operation, Quest, Snapshot, StopState } from '@/types/adventure';

/** Shown at once and taken back if the server refuses. Only changes whose result this phone can work out by itself. */
const optimistic: Operation[] = ['item_done', 'item_delete', 'reorder', 'quest_reorder', 'stop', 'mine'];
export const isOptimistic = (operation: Operation) => optimistic.includes(operation);

/**
 * The trip as it will be once this change is saved. Used for optimistic updates and to show what still waits on the
 * phone. Applying a change twice, or one the server has already saved, changes nothing.
 */
export function applyChange(data: Snapshot, { operation, payload, request_id }: Command, me: string): Snapshot {
  const id = payload.id as string | undefined;
  switch (operation) {
    // Mine alone. The place's visit and its points are the server's to decide, so nothing is claimed here.
    case 'stop': {
      const state = payload.status as StopState;
      return { ...data, items: data.items.map(i => i.id === id ? { ...i, state, done: state === 'done', done_at: state === 'done' ? i.done_at ?? (payload.at as string | undefined) ?? null : null } : i),
        ...(data.mine && state !== 'open' && data.mine.current === id && { mine: { ...data.mine, current: null } }) };
    }
    case 'mine': {
      if (!data.mine) return data;
      const day = payload.day as string | undefined, was = day ? data.mine.days[day] ?? { briefed: false, started: false, ended: false } : null, mark = payload.mark;
      const mine: Mine = { style: (payload.style as Mine['style']) ?? data.mine.style, current: 'id' in payload ? (payload.id as string | null) : data.mine.current,
        days: was ? { ...data.mine.days, [day!]: { briefed: true, started: was.started || mark === 'started', ended: mark === 'ended' || was.ended && mark !== 'resumed' } } : data.mine.days };
      return { ...data, mine };
    }
    case 'item_done':
      return { ...data, items: data.items.map(i => i.id === id ? { ...i, done: payload.done === true } : i) };
    case 'item_delete':
      return { ...data, items: data.items.filter(i => i.id !== id) };
    case 'reorder': {
      const ids = payload.ids as string[], day = data.items.filter(i => i.day === payload.day);
      // Someone else changed the day meanwhile: the server will say so, nothing is guessed here.
      if (day.length !== ids.length || day.some(i => !ids.includes(i.id))) return data;
      const sorted = ids.map(x => day.find(i => i.id === x)!);
      return { ...data, items: data.items.map(i => i.day === payload.day ? sorted.shift()! : i) };
    }
    case 'quest_reorder': {
      const ids = payload.ids as string[];
      if (ids.length !== data.quests.length || data.quests.some(q => !ids.includes(q.id))) return data;
      return { ...data, quests: ids.map(x => data.quests.find(q => q.id === x)!) };
    }
    case 'quest_status':
      return { ...data, quests: data.quests.map(q => q.id === id ? { ...q, status: payload.status as Quest['status'] } : q) };
    case 'quest_done':
      return { ...data, quests: data.quests.map(q => {
        if (q.id !== id || q.done_by?.includes(me)) return q;
        const done_by = [...q.done_by ?? [], me], all = !!q.crew?.length && q.crew.every(c => done_by.includes(c));
        return { ...q, done_by, status: all ? 'COMPLETED' : q.status };
      }) };
    case 'quest_create': {
      if (data.quests.some(q => q.id === request_id)) return data;
      const text = (key: string) => (payload[key] ?? null) as string | null;
      return { ...data, quests: [...data.quests, {
        id: request_id, waiting: true, name: String(payload.name), description: text('description') ?? '', reward: Number(payload.reward), priority: Number(payload.priority),
        status: 'NOT_STARTED', revision: 1, kind: payload.kind as Quest['kind'], due: text('day'), saved_id: text('saved_id'),
        category: payload.category as Quest['category'], proof: payload.proof as Quest['proof'], menu: text('menu'), activity: text('activity'),
        created_by: me, audience: payload.target as Quest['audience'], assignees: payload.assignees as string[] | undefined,
        together: payload.together === true, done_by: [], crew: [],
      }] };
    }
    default: return data;
  }
}
export const withWaiting = (data: Snapshot, waiting: Command[], me: string) => waiting.reduce((now, command) => applyChange(now, command, me), data);

/** No answer, a server that is starting, too many requests or an expired login: worth another try. Anything else is a no. */
export const tryLater = (status: number | undefined) => status === undefined || status <= 0 || status === 401 || status === 408 || status === 429 || status >= 500;

/**
 * Sends what waited, oldest first. A change the server refuses is taken out and reported: left in front it would hold
 * back everything behind it for good.
 */
export async function drain(waiting: Command[], send: (command: Command) => Promise<unknown>, statusOf: (error: unknown) => number | undefined,
  done: (command: Command, refused: number | null) => void, stopped: () => boolean = () => false) {
  for (const command of waiting) {
    if (stopped()) return;
    try { await send(command); } catch (error) {
      const status = statusOf(error);
      if (tryLater(status)) return;
      done(command, status!);
      continue;
    }
    done(command, null);
  }
}

const names: Partial<Record<Operation, string>> = { quest_status: '퀘스트 완료', quest_done: '퀘스트 완료', quest_create: '새 퀘스트', record: '기록', visit: '도착', item_done: '일정 완료', stop: '장소 클리어', mine: '내 여행 설정' };
/** One line for the list of what waits: what it is, and of what. */
export function waitingLabel({ operation, payload }: Command, data: Snapshot) {
  const quest = data.quests.find(q => q.id === (payload.id ?? payload.quest_id))?.name ?? payload.name;
  const stop = operation === 'stop' ? data.items.find(i => i.id === payload.id) : undefined, place = stop && data.places.find(p => p.id === stop.saved_id);
  const what = operation === 'stop' && payload.status !== 'done' ? payload.status === 'skipped' ? '건너뛰기' : '완료 취소' : names[operation] ?? '변경';
  return [what, quest ?? (place && (place.label || place.name))].filter(Boolean).join(' · ');
}
/** What to tell someone whose waiting change was refused. Their own words are given back, never lost. */
export function refusal({ operation, payload }: Command, status: number) {
  const why = status === 409 ? '그사이 다른 메이트가 먼저 바꿨어요.' : status === 403 || status === 404 ? '여행이 끝났거나 권한이 바뀌었어요.' : '서버가 받지 않았어요.';
  const words = [payload.name, payload.title, payload.body].filter((x): x is string => typeof x === 'string' && !!x.trim()).join(' · ');
  return { title: `오프라인에서 남긴 ${names[operation] ?? '변경'}을 저장하지 못했어요`, body: why + (words ? `\n\n쓴 내용: ${words}` : '') };
}
