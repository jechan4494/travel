import type { Fix } from '@/services/geo';
import type { Category } from '@/types/adventure';
import type { Picked } from './places';
import type { LngLat } from './motion';
import type { Stage } from './stage';

export type MapPlace = {
  id: string; name: string; category: Category; lat: number; lng: number;
  /** quests: unfinished quests here; done: completed quests here. */
  visited: boolean; quests: number; done: number; favorite: boolean;
  /** Picture inside the pin: the place's photo URL when known, else a sprite item name (see quests.questArt). */
  photo: string | null; art: string;
  /** Quest state badge (quest-flow.markerOf): tracked star, ready gift, new "!", camera, cutlery, flag, check. */
  marker?: 'tracked' | 'ready' | 'new' | 'photo' | 'food' | 'goal' | 'done' | 'special' | null;
  /** Its number among the stops of the day being planned or travelled. */
  order?: number;
  /** Mine: a stop still ahead (numbered), cleared or skipped; the one I go to next; its day when every day shows; not sent yet;
   *  and how many other stops this place has. */
  stop?: { state: 'open' | 'done' | 'skipped'; next: boolean; day?: number; waiting: boolean; more: number };
  /** A 묵을곳 (basecamp): drawn as a building, not an ordinary pin. */
  stay?: boolean;
};

export type WorldMapProps = {
  stage: Stage;
  home: LngLat;
  places: MapPlace[];
  results: Picked[];
  selected: string | null;
  follow: boolean;
  /** Latest real GPS reading, drawn as a dot with an accuracy circle. */
  gps: Fix | null;
  onFollowChange: (follow: boolean) => void;
  onPickSaved: (id: string) => void;
  onPickPlace: (place: Picked) => void;
  /** Long press (touch) or right click on empty map: make a custom place there. */
  onPickPoint: (lat: number, lng: number) => void;
  /** Plain tap on the map where nothing is drawn (a building, a street): closes things, or picks that spot while choosing. */
  onTapEmpty: (lat: number, lng: number) => void;
  /** Someone is choosing a 묵을곳 or a quest's place: more places show, and any building can be tapped. */
  picking?: 'stay' | 'quest' | null;
  /** The place being looked at but not saved yet: a marker (a lodge for a 묵을곳). */
  draft?: { lat: number; lng: number; stay: boolean } | null;
  /** The map has drawn itself for the first time. */
  onReady?: () => void;
  onMove: (center: LngLat) => void;
  /** Tapping a character (random line in a speech bubble). */
  onCharacterTap: (id: string) => void;
  /** Places glowing as "in progress" (quests started there). */
  active: LngLat[];
  /** Special places (a surprise quest, something a mate just found): they twinkle. A handful at most. */
  special: LngLat[];
  /** Planned order of open quest places: a dashed plan line, never a road route. */
  plan: LngLat[];
  /** The tracked quest's place: when it is off screen an arrow at the screen edge points to it (web map). */
  edge?: { point: LngLat; label: string; inset: { top: number; right: number; bottom: number; left: number } } | null;
  /** The person started (true) or stopped (false) dragging or zooming the map. */
  onInteract?: (moving: boolean) => void;
};
