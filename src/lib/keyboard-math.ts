// The arithmetic behind lib/keyboard. Pure: Node's test runner loads it directly.

/**
 * How much of the app's frame the keyboard hides. `full` is the frame's height without a keyboard, `now` its height at
 * the moment and `top` where the keyboard starts, from the frame's top. Where the system already shrank the frame
 * (Android "resize", some browsers) only what is still hidden counts, so the room is never made twice.
 */
export const covered = (full: number, now: number, top: number) => Math.max(0, Math.round(Math.min(full, now) - top));

/** The sheet's height for each stop while the keyboard takes `lift` points above the sheet's usual bottom edge. */
export function sheetHeights(room: number, top: number, lift: number, peek: number) {
  const tall = Math.max(peek + 80, room - top);
  const full = Math.max(peek, tall - lift);
  const half = Math.min(tall, Math.round(room * 0.52));
  // The top edge stays where it was as long as a field and its button still fit; otherwise the sheet grows upwards.
  return { peek, half: lift ? Math.min(full, Math.max(half - lift, 340)) : half, full };
}

/** How far to scroll so the field is inside the area with a little air around it. 0: it already is. */
export function revealBy(area: { y: number; height: number }, field: { y: number; height: number }, air = 20) {
  // A field above the area is not in it at all (the search box in a sheet's header).
  if (field.y + field.height <= area.y) return 0;
  const above = field.y - area.y - air;
  const below = field.y + field.height + air - (area.y + area.height);
  if (below > 0) return Math.max(0, Math.min(below, above));
  return above < 0 ? above : 0;
}

/** The keyboard starts to move: the height it will have (0: it closes) and how long that takes. */
export type KeyboardStart = (move: { height: number; duration: number }) => void;
