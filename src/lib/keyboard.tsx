// One place that knows how much of the app the on-screen keyboard covers, on iOS, Android and the mobile web, so every
// screen makes room the same way and never twice (no KeyboardAvoidingView or automaticallyAdjustKeyboardInsets besides).
import { useCallback, useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { Dimensions, Keyboard, Platform, TextInput, View, useWindowDimensions, type ViewInstance, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { create } from 'zustand';
import { covered, revealBy } from './keyboard-math';
import { KeyboardSource, onKeyboardStart } from './keyboard-source';

type State = {
  /** Points of the app's own frame hidden behind the keyboard, counted from its bottom edge. 0 when it is closed. */
  overlap: number;
  /** How long the keyboard's own animation takes, so ours moves with it. */
  duration: number;
  /** The app's frame. Unlike the window size on the web, it does not shrink when the keyboard opens. */
  height: number;
  /** Counts every time a field takes focus or grows, so it is brought into view. */
  focus: number;
};
export const useKeyboard = create<State>()(() => ({ overlap: 0, duration: 0, height: 0, focus: 0 }));
/** A field took focus or changed height. Called by the app's TextInput (components/Text). */
export const fieldMoved = () => useKeyboard.setState(s => ({ focus: s.focus + 1 }));

/** The curve of the iOS keyboard; close enough to Android's. */
const curve = Easing.bezier(0.38, 0.7, 0.125, 1);

/** Wraps the whole app: measures it and listens to the keyboard. */
export function KeyboardRoot({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const frame = useRef({ width: 0, full: 0, now: 0 });
  const top = useRef<number | null>(null);
  const update = useCallback((duration: number) => {
    const { full, now } = frame.current;
    const overlap = top.current == null ? 0 : covered(full, now, top.current);
    const old = useKeyboard.getState();
    if (old.overlap !== overlap || old.height !== now) useKeyboard.setState({ overlap, duration, height: now });
  }, []);
  useEffect(() => {
    if (Platform.OS === 'web') {
      const view = typeof window === 'undefined' ? null : window.visualViewport;
      if (!view) return;
      const changed = () => {
        // The browser keeps the page's size and shrinks only the visible part; a pinch zoom is not a keyboard.
        const visible = view.height * view.scale;
        const editing = /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName ?? '');
        top.current = editing && frame.current.now - visible > 80 ? visible : null;
        update(120);
        // Safari also slides the whole page up. The field has its own room now, so the map goes back where it was.
        if (top.current != null && (view.offsetTop > 0 || window.scrollY > 0)) window.scrollTo(0, 0);
      };
      view.addEventListener('resize', changed);
      view.addEventListener('scroll', changed);
      return () => { view.removeEventListener('resize', changed); view.removeEventListener('scroll', changed); };
    }
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillChangeFrame' : 'keyboardDidShow', e => {
      // Android's height leaves out the navigation bar, and screenY is the whole screen in some window modes: the
      // higher of the two is where the keyboard starts. The app's frame reaches the bottom of the screen.
      const screen = Dimensions.get('screen').height;
      const start = ios ? e.endCoordinates.screenY : Math.min(e.endCoordinates.screenY, screen - e.endCoordinates.height);
      top.current = start >= screen ? null : frame.current.full - (screen - start);
      update(ios ? e.duration || 250 : 160);
    });
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', e => {
      top.current = null;
      update(ios ? e?.duration || 250 : 160);
    });
    // Android: the same news as it starts, with the system's own duration. The two above then only confirm it, and still
    // do the whole job where the start is not reported (a floating keyboard, animations turned off).
    const stop = onKeyboardStart(({ height, duration }) => {
      top.current = height > 0 ? frame.current.full - height : null;
      update(duration || 160);
    });
    return () => { show.remove(); hide.remove(); stop(); };
  }, [update]);
  return <View style={[{ flex: 1 }, style]} onLayout={e => {
    const { width, height } = e.nativeEvent.layout;
    // A turned phone starts over; otherwise the tallest frame seen is the one without a keyboard.
    const same = frame.current.width === width;
    frame.current = { width, full: same ? Math.max(frame.current.full, height) : height, now: height };
    update(0);
  }}><KeyboardSource>{children}</KeyboardSource></View>;
}

/** The app's height, steady while the keyboard is open. */
export function useAppHeight() {
  const window = useWindowDimensions().height;
  return useKeyboard(s => s.height) || window;
}

/** Takes the keyboard's room off the bottom of a full screen; `inset` is what the screen already leaves free there. */
export function KeyboardRoom({ children, inset = 0, style }: { children: ReactNode; inset?: number; style?: ViewStyle }) {
  const overlap = useKeyboard(s => s.overlap);
  const duration = useKeyboard(s => s.duration);
  const reduced = useReducedMotion();
  const pad = useSharedValue(0);
  const target = Math.max(0, overlap - inset);
  useEffect(() => { pad.set(withTiming(target, { duration: reduced ? 0 : duration, easing: curve })); }, [target, duration, reduced, pad]);
  const room = useAnimatedStyle(() => ({ paddingBottom: pad.get() }));
  return <Animated.View style={[{ flex: 1 }, style, room]}>{children}</Animated.View>;
}

/** The timing that keeps something moving together with the keyboard. */
export const withKeyboard = (value: number, duration: number) => withTiming(value, { duration, easing: curve });

type Box = { y: number; height: number };
type Measurable = { measureInWindow?: (done: (x: number, y: number, width: number, height: number) => void) => void };
function box(target: unknown): Promise<Box | null> {
  if (!target) return Promise.resolve(null);
  if (Platform.OS === 'web') {
    const r = (target as unknown as { getBoundingClientRect?: () => { top: number; height: number } }).getBoundingClientRect?.();
    return Promise.resolve(r ? { y: r.top, height: r.height } : null);
  }
  return new Promise(done => {
    const view = target as Measurable;
    if (!view.measureInWindow) { done(null); return; }
    view.measureInWindow((_x, y, _w, height) => done(height ? { y, height } : null));
  });
}
const focusedField = () => Platform.OS === 'web'
  ? /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName ?? '') ? document.activeElement : null
  : TextInput.State.currentlyFocusedInput();

/**
 * Keeps the focused field inside a scrolling area while the keyboard is open: when it opens, when focus moves to the
 * next field and when a memo grows. `frame` is the view around the scroller; `scrollTo` gets the new offset.
 */
export function useReveal(frame: RefObject<ViewInstance | null>, offset: RefObject<number>, scrollTo: (y: number) => void) {
  const overlap = useKeyboard(s => s.overlap);
  const duration = useKeyboard(s => s.duration);
  const focus = useKeyboard(s => s.focus);
  const go = useRef(scrollTo);
  useEffect(() => { go.current = scrollTo; });
  useEffect(() => {
    if (!overlap) return;
    let live = true;
    // After the room has been made: before that the area still has its old size.
    const timer = setTimeout(() => void (async () => {
      const [area, field] = await Promise.all([box(frame.current), box(focusedField())]);
      if (!live || !area || !field) return;
      const by = revealBy(area, field);
      if (by) go.current(Math.max(0, offset.current + by));
    })(), duration + 40);
    return () => { live = false; clearTimeout(timer); };
  }, [overlap, duration, focus, frame, offset]);
}
