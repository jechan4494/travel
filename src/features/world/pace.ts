/**
 * Passes on at most one call per `ms`, and always the last one: a character that stops is drawn where it stopped.
 * `stop` drops what is still waiting.
 */
export function pace<T>(run: (value: T) => void, ms: number) {
  let last = -Infinity, waiting: { value: T } | null = null, timer: ReturnType<typeof setTimeout> | null = null;
  const go = (value: T) => { last = Date.now(); waiting = null; run(value); };
  return {
    push(value: T) {
      const left = last + ms - Date.now();
      if (left <= 0 && !timer) return go(value);
      waiting = { value };
      timer ??= setTimeout(() => { timer = null; if (waiting) go(waiting.value); }, Math.max(0, left));
    },
    stop() { if (timer) clearTimeout(timer); timer = null; waiting = null; },
  };
}
