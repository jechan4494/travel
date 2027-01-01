import { useReducedMotion } from 'react-native-reanimated';
import { useEffects } from '@/stores/effects';

/** Less movement: the phone asks for it, or it was chosen in the app's settings. */
export function useCalm() {
  const system = useReducedMotion();
  return useEffects(s => s.calm) || system;
}
