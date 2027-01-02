import { cloud } from '@/lib/cloud';
import { useConnection } from '@/stores/connection';
import { requestFailed } from '@/stores/sync';

/** status 0 means the request never got an HTTP answer (offline, timeout, CORS). */
export class ApiError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

const base = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, '');
export const configured = Boolean(base && (
  /^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(base) ||
  (__DEV__ && /^http:\/\/(localhost|127\.0\.0\.1|10(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2}):\d+$/.test(base))
));

export async function api<T>(path: string, options: {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
} = {}): Promise<T> {
  if (!configured || !cloud) throw new ApiError('Server configuration missing', -1);
  const { data: { session } } = await cloud.auth.getSession();
  if (!session) throw new ApiError('Login required', 401);
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (options.signal?.aborted) abort();
  options.signal?.addEventListener('abort', abort);
  // Render Free may need roughly a minute to wake from idle. Wait for the
  // response on writes too, but never retry them automatically.
  const timer = setTimeout(abort, 75000);
  const finished = useConnection.getState().started();
  try {
    const response = await fetch(base + '/v1' + path, {
      method: options.method ?? 'GET',
      headers: {
        Authorization: 'Bearer ' + session.access_token,
        'Content-Type': 'application/json',
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: controller.signal,
    });
    // Any HTTP answer means the server is up (even a refusal); 502-504 mean it is still starting.
    useConnection.getState().answered(![502, 503, 504].includes(response.status));
    if (!response.ok) {
      const payload = await response.json().catch(() => null) as { message?: unknown } | null;
      const message = typeof payload?.message === 'string' ? payload.message
        : response.status === 429 ? '요청 한도에 도달했어요. 잠시 후 다시 시도해 주세요.'
        : response.status >= 500 ? '서버가 깨어나거나 일시적으로 응답하지 않아요. 잠시 후 다시 시도해 주세요.'
        : '요청을 처리하지 못했어요. 다시 시도해 주세요.';
      requestFailed(options.method ?? 'GET', path, response.status);
      throw new ApiError(message, response.status);
    }
    return response.status === 204 ? undefined as T : await response.json();
  } catch (error) {
    if (options.signal?.aborted) throw error;
    if (controller.signal.aborted || error instanceof TypeError) {
      useConnection.getState().answered(false);
      requestFailed(options.method ?? 'GET', path, 0);
      throw new ApiError('서버에 연결하지 못했어요. 잠시 기다린 뒤 다시 시도해 주세요.', 0);
    }
    throw error;
  } finally {
    clearTimeout(timer);
    finished();
    options.signal?.removeEventListener('abort', abort);
  }
}

let waking: Promise<boolean> | null = null;
/**
 * Knock on /health (no login needed) so a sleeping Render Free server starts booting the moment the app
 * opens, before any screen asks it for data. Feeds the same status banner as api(). Resolves true once
 * the server answers; one knock at a time.
 */
export function wakeServer(): Promise<boolean> {
  if (!configured) return Promise.resolve(false);
  if (waking) return waking;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 75000);
  const finished = useConnection.getState().started();
  waking = fetch(base + '/health', { signal: controller.signal })
    .then(response => {
      const up = response.ok;
      useConnection.getState().answered(up);
      return up;
    })
    .catch(() => { useConnection.getState().answered(false); return false; })
    .finally(() => { clearTimeout(timer); finished(); waking = null; });
  return waking;
}

/**
 * Retry policy for reads: refusals (4xx) are final; no answer, or a server that is starting (5xx), is tried
 * again up to 3 times with growing waits (2 s, 4 s, 8 s), so a sleeping server or a roaming hiccup recovers
 * without a reload and without an endless spinner.
 */
export function retryRead(count: number, error: unknown) {
  if (error instanceof ApiError && error.status > 0 && error.status < 500) return false;
  if (error instanceof ApiError && error.status === -1) return false;
  return count < 3;
}
export const retryDelay = (attempt: number) => Math.min(10_000, 2000 * 2 ** attempt);
