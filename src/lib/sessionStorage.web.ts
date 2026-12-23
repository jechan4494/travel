// The browser keeps the session in localStorage ("로그인 상태 유지", the default) or, when the person unticks it
// (a shared or borrowed computer), in sessionStorage: then closing the browser signs them out on this computer.
const REMEMBER = 'tq-remember';

const kept = () => window.localStorage.getItem(REMEMBER) !== '0';
const store = () => kept() ? window.localStorage : window.sessionStorage;

/** Choose before signing in. Moves a session that is already stored so it is never in both places. */
export function rememberLogin(on: boolean) {
  const from = store();
  if (on) window.localStorage.removeItem(REMEMBER); else window.localStorage.setItem(REMEMBER, '0');
  const to = store();
  if (from === to) return;
  for (const key of Object.keys(from)) if (key.startsWith('sb-')) { to.setItem(key, from.getItem(key)!); from.removeItem(key); }
}
export const remembersLogin = kept;

export const sessionStorage = {
  getItem: async (key: string) => store().getItem(key),
  setItem: async (key: string, value: string) => { store().setItem(key, value); },
  // Signing out clears both, whichever was in use.
  removeItem: async (key: string) => { window.localStorage.removeItem(key); window.sessionStorage.removeItem(key); },
};
