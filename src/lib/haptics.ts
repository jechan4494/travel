import * as Haptics from 'expo-haptics';
import { useEffects } from '@/stores/effects';

/** The one place that makes the phone vibrate, so the setting covers all of it. */
export type Feel = 'tick' | 'light' | 'medium' | 'success' | 'special';
export function feel(kind: Feel) {
  if (!useEffects.getState().haptics) return;
  const quiet = () => {};
  if (kind === 'tick') void Haptics.selectionAsync().catch(quiet);
  else if (kind === 'light') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(quiet);
  else if (kind === 'medium') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(quiet);
  else {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(quiet);
    // A second, softer beat for the moments worth remembering.
    if (kind === 'special') setTimeout(() => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(quiet), 220);
  }
}
