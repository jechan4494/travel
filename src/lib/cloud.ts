import 'react-native-url-polyfill/auto';
import './crypto';
import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import { sessionStorage } from './sessionStorage';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

// HTTPS only, except a local Supabase (supabase start, or the E2E stack) on this computer in development.
const local = __DEV__ && !!url && /^http:\/\/(localhost|127\.0\.0\.1):\d+\/?$/.test(url);
const ready = !!url && (/^https:\/\/[a-z0-9.-]+\/?$/i.test(url) || local) && !!key?.startsWith('sb_publishable_');
export const cloud = ready
  ? createClient(url!, key!, { auth: {
      storage: sessionStorage,
      autoRefreshToken: true, persistSession: true, detectSessionInUrl: false, // features/auth/arrival reads the address
      // On a phone another app could catch the way back, so only the app that set out can use what comes back.
      // In the browser a link from an e-mail must also work where it was not asked for.
      flowType: Platform.OS === 'web' ? 'implicit' : 'pkce',
    } })
  : null;

/** Asks for the mail with a link to set a new password. The link opens the web site, whichever device asked. */
export async function sendReset(email: string) {
  const mail = createClient(url!, key!, { auth: { storageKey: 'reset', persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, flowType: 'implicit' } });
  return mail.auth.resetPasswordForEmail(email, { redirectTo: Platform.OS === 'web' ? window.location.origin + '/reset' : undefined });
}

/** Whether the server takes Kakao sign-ins now. Nothing is offered that would only fail. */
export async function kakaoOn() {
  if (!ready) return false;
  const r = await fetch(url!.replace(/\/$/, '') + '/auth/v1/settings', { headers: { apikey: key! } });
  if (!r.ok) throw new Error('settings ' + r.status);
  return (await r.json() as { external?: { kakao?: boolean } }).external?.kakao === true;
}
