import { Redirect, useLocalSearchParams } from 'expo-router';
import { FRIEND_CODE, normalizeCode } from '@/features/social/api';
import { holdInvite, validCode } from '@/features/trips/invite';
import { remember } from '@/services/offline';

/**
 * /join?code=... (trip invite) or /join?friend=... (friend code): remember it on this device, then open the map,
 * which asks to sign up or log in if needed. The invite survives sign-up, email confirmation and onboarding.
 */
export default function Join() {
  const { code, friend } = useLocalSearchParams<{ code?: string; friend?: string }>();
  if (validCode(code)) holdInvite(code);
  if (typeof friend === 'string' && FRIEND_CODE.test(normalizeCode(friend))) {
    remember('pending-friend', normalizeCode(friend));
    return <Redirect href={{ pathname: '/', params: { tab: 'friends', at: 'link-' + normalizeCode(friend) } }} />;
  }
  return <Redirect href="/" />;
}
