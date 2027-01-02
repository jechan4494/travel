/**
 * What a link or a sign-in page said in the address when it sent the person back here. Read once at start (index.js),
 * before the router, and taken out of the address, so it stays in no history entry and no shared link. Only known codes
 * are kept: the address can be written by anybody, so its words are never shown.
 */
export type Arrival = { recovery: boolean; error: string | null; tokens: { access_token: string; refresh_token: string } | null };

export function readArrival(search: string, hash: string): Arrival {
  const q = new URLSearchParams(search), h = new URLSearchParams(hash.replace(/^#/, ''));
  const get = (k: string) => h.get(k) ?? q.get(k);
  const error = get('error') || get('error_code') ? get('error_code') || get('error') : null;
  const access_token = h.get('access_token'), refresh_token = h.get('refresh_token');
  return { tokens: !error && access_token && refresh_token ? { access_token, refresh_token } : null,
    recovery: !error && h.get('type') === 'recovery' && !!access_token, error: error && /^[a-z_]{1,60}$/.test(error) ? error : error ? 'unknown' : null };
}

const here = typeof window !== 'undefined' && window.location ? window.location : null;
export const arrival: Arrival = here?.hash !== undefined ? readArrival(here.search, here.hash) : { recovery: false, error: null, tokens: null };
if (here && (arrival.error || arrival.tokens)) window.history.replaceState(window.history.state, '', here.pathname);

/** The failure to tell about, once. */
export function takeError() { const e = arrival.error; arrival.error = null; return e; }
