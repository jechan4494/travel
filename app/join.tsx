import { Redirect, useLocalSearchParams } from 'expo-router';
import { holdInvite, validCode } from '@/features/trips/invite';

/** /join?code=... : remember the invite, then open the map, which asks to sign up or log in if needed. */
export default function Join() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  if (validCode(code)) holdInvite(code);
  return <Redirect href="/" />;
}
