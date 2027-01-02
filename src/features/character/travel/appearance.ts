import type { Look } from '../look';
import { characters, type Variant } from './assets';
import type { CharacterId, Gender } from './motions';

export const characterIds = Object.keys(characters) as CharacterId[];

/** Which traveller a look means. An unknown id is the first one, and a missing gender the one it was drawn for first. */
export function appearanceOf(look: Look | null | undefined): { id: CharacterId; gender: Gender } {
  const id = characterIds.find(c => c === look?.characterId) ?? characterIds[0]!;
  const gender = look?.appearanceGender;
  return { id, gender: gender === 'male' || gender === 'female' ? gender : characters[id].defaultGender };
}
export const getAppearance = (id: CharacterId, gender?: Gender): Variant => characters[id].variants[gender ?? characters[id].defaultGender];
