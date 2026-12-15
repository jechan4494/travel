import { cloud } from '@/lib/cloud';

const base = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, '');
export const configured = Boolean(base && (
  /^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(base) ||
  (__DEV__ && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(base))
));

export async function api<T>(path: string, options: {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
} = {}): Promise<T> {
  if (!configured || !cloud) throw Error('Server configuration missing');
  const { data: { session } } = await cloud.auth.getSession();
  if (!session) throw Error('Login required');
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (options.signal?.aborted) abort();
  options.signal?.addEventListener('abort', abort);
  const timer = setTimeout(abort, 27000);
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
    if (!response.ok) throw Error('HTTP ' + response.status);
    return response.status === 204 ? undefined as T : await response.json();
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', abort);
  }
}
