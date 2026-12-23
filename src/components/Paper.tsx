import type { ReactNode } from 'react';
import { View } from 'react-native';
import { color, radius, spacing } from '@/theme/tokens';

/** The game's pastel surface inside a themed (possibly dark) Screen, so its fixed palette always reads. */
export function Paper({ children }: { children: ReactNode }) {
  return <View style={{ backgroundColor: color.bg, borderRadius: radius.xl, padding: spacing.lg, gap: spacing.md }}>{children}</View>;
}
