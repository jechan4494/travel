import { useQueryClient } from '@tanstack/react-query';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useProfile } from '@/features/social/api';
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { useUser } from '@/features/auth/user';
import { notify } from '@/lib/dialog';
import { ApiError } from '@/services/api';
import { inviteProblem, requestJoin } from './joins';
import { read, remember } from '@/services/offline';
import { useSelection } from '@/stores/selection';

const KEY = 'pending-invite';
/** The first-version one-time link code (20 hex characters). */
export const legacyCode = (code: unknown): code is string => typeof code === 'string' && /^[a-f0-9]{20}$/i.test(code.trim());
/** A trip code such as OSAKA-X7K29P (202612240001). */
export const tripCode = (code: unknown): boolean => typeof code === 'string' && /^[A-Za-z]{2,6}-[2-9A-Za-z]{6}$/.test(code.trim());
export const validCode = (code: unknown): code is string => typeof code === 'string' && (legacyCode(code) || tripCode(code));

/** A link the partner can open: the web address of this app, or the app's own scheme on a phone build. */
export function inviteLink(code: string) {
  if (Platform.OS === 'web' && typeof window !== 'undefined') return `${window.location.origin}/join?code=${code}`;
  return Linking.createURL('/join', { queryParams: { code } });
}

/** Keep an invite until the partner has signed up or logged in (survives the email-confirmation round trip). */
const listeners = new Set<() => void>();
export function holdInvite(code: string) {
  const value = code.trim();
  remember(KEY, tripCode(value) ? value.toUpperCase() : value.toLowerCase());
  for (const listener of listeners) listener();
}
export function pendingInvite() { const code = read<string>(KEY); return validCode(code) ? code : null; }
export function dropInvite() { remember(KEY, undefined); }

/**
 * Once someone is logged in (and has made their character) with a held invite, continue it. A trip code opens
 * the invite screen (trip preview, then accept or decline); a first-version link asks to join at once.
 * Signed-in users only.
 */
export function InviteJoiner() {
  const user = useUser();
  const profile = useProfile();
  // Onboarding first: the invite waits (it is kept on the device) until the character exists.
  const waiting = !!profile.data && !profile.data.onboarded;
  const client = useQueryClient();
  const select = useSelection(s => s.select);
  const running = useRef(false);
  // A link opened while already logged in: run as soon as the invite is held.
  const [held, setHeld] = useState(0);
  useEffect(() => {
    const listener = () => setHeld(n => n + 1);
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }, []);
  useEffect(() => {
    const code = pendingInvite();
    if (!user || !code || running.current || waiting || profile.isPending) return;
    if (tripCode(code)) {
      dropInvite();
      router.push({ pathname: '/invite', params: { code } });
      return;
    }
    running.current = true;
    void (async () => {
      try {
        await requestJoin(code, user, client, select);
        dropInvite();
      } catch (error) {
        // Offline or the server asleep: keep the invite and try again next launch.
        if (error instanceof ApiError && (error.status === 0 || error.status >= 500)) return;
        dropInvite();
        const [title, body] = inviteProblem(error);
        notify(title!, body);
      } finally {
        running.current = false;
      }
    })();
  }, [user, client, select, held, waiting, profile.isPending]);
  return null;
}
