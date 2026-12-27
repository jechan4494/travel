// Controls the tutorial can point at. A control says where it is with ref={anchor('name')}; nothing is measured unless a
// guide is on screen. A control inside the bottom sheet is named 'sheet:…': it can be pressed only where the sheet's own
// frame ('sheet', in ui.tsx) shows it.
import type { Box } from './layout';

type Measurable = { isConnected?: boolean; measureInWindow: (done: (x: number, y: number, width: number, height: number) => void) => void };
const mounted = new Map<string, Measurable[]>();
const refs = new Map<string, (node: unknown) => (() => void) | undefined>();

/** The same function for the same name on every render, so React does not take the ref off and on. */
export function anchor(name: string) {
  let ref = refs.get(name);
  if (!ref) {
    ref = raw => {
      const node = raw as Measurable | null;
      if (!node) return undefined;
      mounted.set(name, [...mounted.get(name) ?? [], node]);
      return () => { mounted.set(name, (mounted.get(name) ?? []).filter(n => n !== node)); };
    };
    refs.set(name, ref);
  }
  return ref;
}

/** Where the newest control of that name is in the window, or null when it is not on screen. */
export function measure(name: string): Promise<Box | null> {
  // react-native-web does not run a ref's clean-up: leave out what has gone from the page.
  const there = (mounted.get(name) ?? []).filter(n => n.isConnected !== false);
  mounted.set(name, there);
  const node = there.at(-1);
  if (!node) return Promise.resolve(null);
  return new Promise(done => {
    // A view on its way out may never answer.
    const timer = setTimeout(() => done(null), 300);
    node.measureInWindow((x, y, width, height) => {
      clearTimeout(timer);
      done([x, y, width, height].every(Number.isFinite) && width > 0 && height > 0 ? { x, y, width, height } : null);
    });
  });
}

/** The open sheet's way to scroll by some points (ui.tsx), for targets further down. */
export const sheetScroll: { by: ((points: number) => void) | null } = { by: null };
