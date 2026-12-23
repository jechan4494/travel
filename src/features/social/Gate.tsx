import { router, usePathname } from 'expo-router';
import { useEffect } from 'react';
import { needsOnboarding, useProfile } from './api';

/** Signed in but no nickname or character yet: onboarding first. Old servers (no profile API) are never blocked. */
export function OnboardingGate() {
  const profile = useProfile();
  const path = usePathname();
  const needed = needsOnboarding(profile);
  useEffect(() => {
    if (needed && path !== '/onboarding' && !path.startsWith('/account')) router.replace('/onboarding');
  }, [needed, path]);
  return null;
}
