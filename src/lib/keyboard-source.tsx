import type { ReactNode } from 'react';
import type { KeyboardStart } from './keyboard-math';

/** iOS says when its keyboard starts to move and browsers have the visual viewport: only Android needs help. */
export const KeyboardSource = ({ children }: { children: ReactNode }) => <>{children}</>;
export const onKeyboardStart = (_start: KeyboardStart): (() => void) => () => undefined;
