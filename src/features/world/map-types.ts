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
  marker?: 'tracked' | 'ready' | 'new' | 'photo' | 'food' | 'goal' | 'done' | null;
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
  /** Plain tap on empty map. */
  onTapEmpty: () => void;
  onMove: (center: LngLat) => void;
  /** Tapping a character (random line in a speech bubble). */
  onCharacterTap: (id: string) => void;
  /** Places glowing as "in progress" (quests started there). */
  active: LngLat[];
  /** Planned order of open quest places: a dashed plan line, never a road route. */
  plan: LngLat[];
  /** The tracked quest's place: when it is off screen an arrow at the screen edge points to it (web map). */
  edge?: { point: LngLat; label: string; inset: { top: number; right: number; bottom: number; left: number } } | null;
  /** The person started (true) or stopped (false) dragging or zooming the map. */
  onInteract?: (moving: boolean) => void;
};
