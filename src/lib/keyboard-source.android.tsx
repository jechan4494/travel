import type { ReactNode } from 'react';
import { KeyboardEvents, KeyboardProvider } from 'react-native-keyboard-controller';
import type { KeyboardStart } from './keyboard-math';

// React Native reports Android's keyboard only once it is fully open or closed, so the sheet used to follow after it.
// react-native-keyboard-controller (MIT) reads the system's own animation: when it starts, how long it takes and where
// it ends. Only that is used; making room stays with lib/keyboard, so it is never made twice.
export const KeyboardSource = ({ children }: { children: ReactNode }) => <KeyboardProvider preload={false}>{children}</KeyboardProvider>;

export function onKeyboardStart(start: KeyboardStart) {
  const subs = [
    KeyboardEvents.addListener('keyboardWillShow', e => start({ height: e.height, duration: e.duration })),
    KeyboardEvents.addListener('keyboardWillHide', e => start({ height: 0, duration: e.duration })),
  ];
  return () => subs.forEach(s => s.remove());
}
