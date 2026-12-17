/** Secondary screens opened as sheets over the world map. The map itself is the home route. */
export const screens = [
  ['journal', '추억 앨범'],
  ['itinerary', '일정'],
  ['expenses', '경비'],
] as const;
export type ScreenName = (typeof screens)[number][0];
export const titleOf = (name: ScreenName) => screens.find(([id]) => id === name)![1];
