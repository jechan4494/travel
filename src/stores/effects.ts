import { create } from 'zustand';
import { read, remember } from '@/services/offline';

/** How the app feels on this device: small choices, kept here like the rest of them. */
export type Effects = {
  /** Vibration. */
  haptics: boolean;
  /** Confetti, sparkles and map effects. Without them every event still says what happened. */
  sparkle: boolean;
  /** Less movement, on top of the phone's own "reduce motion". */
  calm: boolean;
  /** Surprise and hidden quests may be offered while travelling. */
  surprise: boolean;
};
const defaults: Effects = { haptics: true, sparkle: true, calm: false, surprise: true };
const key = 'effects';

export const useEffects = create<Effects>()(() => ({ ...defaults, ...read<Partial<Effects>>(key) }));
export function setEffect(name: keyof Effects, on: boolean) {
  useEffects.setState({ [name]: on });
  const { haptics, sparkle, calm, surprise } = useEffects.getState();
  remember(key, { haptics, sparkle, calm, surprise });
}
