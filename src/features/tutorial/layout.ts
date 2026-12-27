// Where the spotlight and the speech bubble go. Pure: Node's test runner loads it directly.

export type Box = { x: number; y: number; width: number; height: number };
export type Area = { width: number; height: number; top: number; bottom: number };

/** Whether the target can really be seen and pressed: big enough and inside the part of the screen that shows it. */
export function placeOf(box: Box | null, within: Box): 'here' | 'above' | 'below' | 'gone' {
  if (!box || box.width < 8 || box.height < 8) return 'gone';
  const middle = box.x + box.width / 2;
  if (middle < within.x || middle > within.x + within.width) return 'gone';
  // A tall card counts once its top part shows; a button has to show whole (a pixel or two aside).
  const need = Math.min(box.height, within.height * 0.4);
  if (box.y + need > within.y + within.height + 2) return 'below';
  if (box.y + box.height - need < within.y - 2) return 'above';
  return 'here';
}

/** The target cut to what is visible, with a little air around it. */
export function holeOf(box: Box, within: Box, air = 6): Box {
  const top = Math.max(box.y - air, within.y - air), left = Math.max(box.x - air, 2);
  const bottom = Math.min(box.y + box.height + air, within.y + within.height + air), right = Math.min(box.x + box.width + air, within.x + within.width - 2);
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** Room the pointing arrow takes between the target and the bubble. */
export const ARROW = 30;
/**
 * The bubble's top edge and which side of the target it is on. It takes the side with room and never covers the target;
 * only when neither side has room (a card filling the screen) does it sit on the target's far end.
 */
export function bubbleAt(hole: Box | null, height: number, area: Area, sheetTop?: number) {
  const last = Math.max(area.top, area.bottom - height);
  if (!hole) return { top: Math.min(area.top, last), side: null };
  // A target in a half-open sheet: speak from the map above it, so the form being checked stays readable.
  if (sheetTop != null && sheetTop - 8 - height >= area.top) return { top: sheetTop - 8 - height, side: 'above' as const };
  const above = hole.y - ARROW - height, below = hole.y + hole.height + ARROW;
  const fitsAbove = above >= area.top, fitsBelow = below <= last;
  // Prefer the side nearer the middle of the screen: it is where people are looking.
  if (fitsBelow && (!fitsAbove || hole.y + hole.height / 2 < area.height / 2)) return { top: below, side: 'below' as const };
  if (fitsAbove) return { top: above, side: 'above' as const };
  return { top: hole.y - area.top > area.bottom - hole.y - hole.height ? area.top : last, side: null };
}

/** The dimmed screen with a rounded hole, as one SVG path (even-odd). */
export function maskPath(width: number, height: number, hole: Box, radius: number) {
  const r = Math.min(radius, hole.width / 2, hole.height / 2), { x, y } = hole, right = x + hole.width, bottom = y + hole.height;
  return `M0 0H${width}V${height}H0Z M${x + r} ${y}H${right - r}A${r} ${r} 0 0 1 ${right} ${y + r}V${bottom - r}A${r} ${r} 0 0 1 ${right - r} ${bottom}`
    + `H${x + r}A${r} ${r} 0 0 1 ${x} ${bottom - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
}
