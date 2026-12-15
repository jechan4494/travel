import { useColorScheme } from 'react-native';
import { create } from 'zustand';
import { palette, type Mode } from '@/theme/tokens';

export const useAppearance = create<{ mode: Mode; select: (mode: Mode) => void }>((set) => ({
  mode: '시스템',
  select: (mode) => set({ mode }),
}));

export function useColors() {
  const mode = useAppearance((state) => state.mode);
  return palette(mode, useColorScheme() === 'dark');
}
