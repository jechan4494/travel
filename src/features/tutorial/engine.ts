// The tutorial engine: which step of a guide a person is on, when it moves on, and what is kept on the device. It knows
// nothing about the app's screens: a guide (guides.ts) describes its steps over "facts", a plain picture of the app
// right now. Pure: Node's test runner loads it directly.

/** What to say and point at in one situation. The first scene whose `when` holds is shown. */
export type Scene<F> = {
  when?: (f: F) => boolean;
  say: string;
  /** Anchor (anchors.ts) of the control to press. Left out: the whole screen is free, nothing is dimmed. */
  target?: string;
  /** Another control that does the same, for when the target is not on screen. */
  other?: string;
  /** Said instead while the target is not on screen. */
  missing?: string;
  /** Scroll the sheet to the target by itself (for looking at something, not while filling in a form). */
  reveal?: boolean;
  /** Point at the target without dimming the rest, when the map is just as good a way. */
  light?: boolean;
  /** "다음" is offered here: there is only something to look at. */
  ready?: (f: F) => boolean;
};
export type Step<F> = {
  id: string;
  title: string;
  /** Left out for trips where the step makes no sense (no nights, not the owner). */
  applies?: (f: F) => boolean;
  /** Really done, judged by saved data rather than by a press. Such a step is passed by itself, or never shown at all. */
  done?: (f: F) => boolean;
  /** Said once when `done` turns true in front of the person. */
  cheer?: string;
  /** A step with several things to look at, one after another. */
  pages?: (f: F) => string[];
  scenes: Scene<F>[];
  /** An extra way past the step with its own meaning ("혼자 가는 여행이야"). */
  alone?: string;
};
export type Guide<F> = {
  id: string;
  title: string;
  about: string;
  /** Starts by itself when this holds (only for people who finished `after`). Left out: only when asked for. */
  auto?: (f: F) => boolean;
  after?: string;
  steps: Step<F>[];
  end: { title: string; say: string };
};

/** END: every step is behind; the closing card shows. */
export const END = 'end';
/** running: carries on after a restart. paused: closed by the person, only settings opens it again. done: seen to the end. */
export type Status = 'running' | 'paused' | 'done';
export type Run = {
  trip: string; status: Status; step: string; page: number;
  /** The furthest step so far. Steps before it are only looked at again: nothing is asked for, 다음 always works. */
  reached: string;
  /** Travelling alone: nothing about companions. */
  solo?: boolean;
};
/** Kept per person on this device. `active` is the one guide on screen. */
export type Book = { v: 1; active: string | null; runs: Record<string, Run> };
export const emptyBook: Book = { v: 1, active: null, runs: {} };

/** Anything unreadable (an older or damaged file) counts as never started. */
export function toBook(raw: unknown): Book {
  const book = raw as Partial<Book> | undefined;
  return book && book.v === 1 && book.runs && typeof book.runs === 'object' ? { v: 1, active: book.active ?? null, runs: book.runs } : emptyBook;
}

const indexOf = <F>(guide: Guide<F>, id: string) => id === END ? guide.steps.length : guide.steps.findIndex(s => s.id === id);
const idAt = <F>(guide: Guide<F>, i: number) => guide.steps[i]?.id ?? END;

/** again: a look back from settings. Every step shows, also ones done long ago, and none has to be carried out. */
export function begin<F>(guide: Guide<F>, trip: string, again = false): Run {
  return { trip, status: 'running', step: idAt(guide, 0), page: 0, reached: again ? END : idAt(guide, 0) };
}

/** Looking again at a step already behind. */
export const reviewing = <F>(guide: Guide<F>, run: Run) => run.step !== END && indexOf(guide, run.step) < indexOf(guide, run.reached);

function moveTo<F>(guide: Guide<F>, run: Run, i: number): Run {
  const step = idAt(guide, i);
  return { ...run, step, page: 0, reached: i > indexOf(guide, run.reached) ? step : run.reached };
}

/** Passes steps that do not apply or are already done. The same run comes back when there is nothing to pass. */
export function settle<F>(guide: Guide<F>, run: Run, facts: F): Run {
  let now = run;
  // A step or guide renamed by an app update: start over rather than get stuck.
  if (indexOf(guide, now.step) < 0) now = { ...now, step: idAt(guide, 0), page: 0 };
  if (indexOf(guide, now.reached) < 0) now = { ...now, reached: now.step };
  while (now.step !== END) {
    const step = guide.steps[indexOf(guide, now.step)]!;
    const pass = step.applies && !step.applies(facts) || (!reviewing(guide, now) && step.done?.(facts));
    if (!pass) break;
    now = moveTo(guide, now, indexOf(guide, now.step) + 1);
  }
  return now;
}

/** 다음 (all: 건너뛰기, past every page of the step). */
export function forward<F>(guide: Guide<F>, run: Run, facts: F, all = false): Run {
  if (run.step === END) return run;
  const i = indexOf(guide, run.step);
  const pages = guide.steps[i]?.pages?.(facts).length ?? 1;
  if (!all && run.page + 1 < pages) return { ...run, page: run.page + 1 };
  return settle(guide, moveTo(guide, run, i + 1), facts);
}

/** The step 이전 leads to, or null on the first one. */
function before<F>(guide: Guide<F>, run: Run, facts: F) {
  for (let i = indexOf(guide, run.step) - 1; i >= 0; i--) if (guide.steps[i]!.applies?.(facts) ?? true) return i;
  return null;
}
export const canGoBack = <F>(guide: Guide<F>, run: Run, facts: F) => run.page > 0 || before(guide, run, facts) !== null;
export function backward<F>(guide: Guide<F>, run: Run, facts: F): Run {
  if (run.page > 0) return { ...run, page: run.page - 1 };
  const i = before(guide, run, facts);
  return i === null ? run : moveTo(guide, run, i);
}

/** "2 / 7": only the steps this trip has. */
export function progress<F>(guide: Guide<F>, run: Run, facts: F) {
  const list = guide.steps.filter(s => s.applies?.(facts) ?? true);
  const at = list.findIndex(s => s.id === run.step);
  return { at: at < 0 ? list.length : at + 1, total: list.length };
}

export function sceneOf<F>(guide: Guide<F>, run: Run, facts: F) {
  const step = guide.steps[indexOf(guide, run.step)];
  const scene = step?.scenes.find(s => s.when?.(facts) ?? true);
  return step && scene ? { step, scene, ready: reviewing(guide, run) || !!scene.ready?.(facts) } : null;
}

// ---- the book: which guide is on screen

export const open = (book: Book, guide: string, run: Run): Book => ({ v: 1, active: guide, runs: { ...book.runs, [guide]: run } });

/** Closed by the person or seen to the end. A guide once finished stays finished, also when a second look is cut short. */
export function close(book: Book, status: 'paused' | 'done', finished: boolean): Book {
  const id = book.active, run = id ? book.runs[id] : undefined;
  if (!id || !run) return { ...book, active: null };
  return { v: 1, active: null, runs: { ...book.runs, [id]: { ...run, status: finished ? 'done' : status } } };
}

/** The first trip I make myself starts the tutorial; not a later one, and not once it was finished or closed. */
export function startsWithTrip(book: Book, guide: string, tripsBefore: { owner_id: string }[], me: string) {
  const status = book.runs[guide]?.status;
  return status !== 'done' && status !== 'paused' && !tripsBefore.some(t => t.owner_id === me);
}

/** A guide to offer at this moment, when nothing else is on screen: never seen, its time has come, its basics finished. */
export function dueGuide<F>(guides: Guide<F>[], book: Book, facts: F) {
  if (book.active) return null;
  return guides.find(g => g.auto && !book.runs[g.id] && (!g.after || book.runs[g.after]?.status === 'done') && g.auto(facts)) ?? null;
}
