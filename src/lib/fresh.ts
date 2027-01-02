/**
 * A new version was put online while this page was open: the parts it loads later are no longer there, and a screen would
 * stay empty. The page is loaded again, once; a second failure soon after is something else and is left alone.
 */
const gone = /Loading module .+ failed|Requiring unknown module|dynamically imported module|Loading chunk/i;
const key = 'tripquest:reloaded';

export const isStale = (message: unknown, last: number, now: number) => gone.test(String(message ?? '')) && now - last > 60_000;

if (typeof __DEV__ !== 'undefined' && !__DEV__ && typeof window !== 'undefined' && typeof window.addEventListener === 'function' && window.location) {
  const look = (message: unknown) => {
    try {
      const now = Date.now();
      if (!navigator.onLine || !isStale(message, Number(sessionStorage.getItem(key) ?? 0), now)) return;
      sessionStorage.setItem(key, String(now));
      window.location.reload();
    } catch { /* No storage: a reload could repeat for ever, so none. */ }
  };
  window.addEventListener('error', e => look(e.message || (e.error as Error | undefined)?.message));
  window.addEventListener('unhandledrejection', e => look((e.reason as Error | undefined)?.message ?? e.reason));
}
