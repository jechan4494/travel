import type { Category } from '@/types/adventure';
import type { Picked } from './places';
import type { LngLat } from './motion';
import type { Stage } from './stage';

export type MapPlace = {
  id: string; name: string; category: Category; lat: number; lng: number;
  visited: boolean; quests: number; favorite: boolean;
};

export type WorldMapProps = {
  stage: Stage;
  home: LngLat;
  places: MapPlace[];
  results: Picked[];
  selected: string | null;
  follow: boolean;
  onFollowChange: (follow: boolean) => void;
  onPickSaved: (id: string) => void;
  onPickPlace: (place: Picked) => void;
  onPickPoint: (lat: number, lng: number) => void;
  onMove: (center: LngLat) => void;
};
