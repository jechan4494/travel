import { Alert, Platform } from 'react-native';
import { create } from 'zustand';

export type Dialog = { id: number; title: string; body: string; label: string; ok?: () => void };

/** Notices and questions waiting to be shown on the web, one at a time (components/DialogHost draws them). */
export const useDialogs = create<{ queue: Dialog[]; add: (dialog: Omit<Dialog, 'id'>) => void; close: (id: number) => void }>(set => ({
  queue: [],
  // The same message twice in a row is one popup.
  add: dialog => set(s => s.queue.some(d => d.title === dialog.title && d.body === dialog.body) ? s
    : { queue: [...s.queue, { ...dialog, id: (s.queue.at(-1)?.id ?? 0) + 1 }] }),
  close: id => set(s => ({ queue: s.queue.filter(d => d.id !== id) })),
}));

// The app draws its own popup on the web (browser alert/confirm boxes look foreign and freeze the map). Installed apps
// keep the system alert, which also shows above native modal screens.
export function notify(title: string, body = '') {
  if (Platform.OS === 'web') useDialogs.getState().add({ title, body, label: '확인' });
  else Alert.alert(title, body);
}

export function confirmAction(title: string, body: string, ok: () => void, label = '확인') {
  if (Platform.OS === 'web') { useDialogs.getState().add({ title, body, label, ok }); return; }
  Alert.alert(title, body, [{ text: '취소', style: 'cancel' }, { text: label, style: 'destructive', onPress: ok }]);
}
