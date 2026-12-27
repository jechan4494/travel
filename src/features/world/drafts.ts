import { useCallback, useState } from 'react';

// Half-filled forms survive closing a sheet, going back and picking again. In memory only: booking notes and the like
// are never written to the device before they are saved.
const drafts = new Map<string, unknown>();

export function useDraft<T>(key: string, initial: T): [T, (next: T) => void] {
  const [value, setValue] = useState<T>(() => drafts.has(key) ? drafts.get(key) as T : initial);
  const put = useCallback((next: T) => { drafts.set(key, next); setValue(next); }, [key]);
  return [value, put];
}
/** Forget every draft of a form once it is saved. */
export function clearDrafts(prefix: string) {
  for (const key of [...drafts.keys()]) if (key.startsWith(prefix)) drafts.delete(key);
}
