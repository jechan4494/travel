import { useEffect, useRef } from 'react';
import { BackHandler, Platform } from 'react-native';

/**
 * While something is open over the map, "back" closes it instead of leaving the screen: Android's back button, and in
 * a browser the back button or gesture and Escape. One history entry stands for whatever is open, however many steps
 * deep; it is taken away again when everything was closed another way.
 */
export function useBack(active: boolean, back: () => void) {
  const latest = useRef(back);
  useEffect(() => { latest.current = back; });
  useEffect(() => {
    if (!active) return;
    if (Platform.OS !== 'web') {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => { latest.current(); return true; });
      return () => sub.remove();
    }
    const mark = () => window.history.pushState({ ...window.history.state, tqLayer: true }, '');
    let mine = true;
    mark();
    const popped = () => {
      if (window.history.state?.tqLayer) return;
      mine = false;
      latest.current();
      // Still open after one step back (a sheet over a sheet): the next back should close that one too.
      setTimeout(() => { if (alive && !mine) { mine = true; mark(); } }, 0);
    };
    let alive = true;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); latest.current(); } };
    window.addEventListener('popstate', popped);
    window.addEventListener('keydown', key);
    return () => {
      alive = false;
      window.removeEventListener('popstate', popped);
      window.removeEventListener('keydown', key);
      if (mine && window.history.state?.tqLayer) window.history.back();
    };
  }, [active]);
}
