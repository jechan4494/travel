import { Image } from 'react-native';
import { ChibiFace } from '@/features/character/ChibiView';
import type { Look } from '@/features/character/look';
import { TravelFace } from '@/features/character/travel/TravelSprite';
import type { Model } from '../characters';
import { extras, type Extra } from '../sprite-assets';

export type Mood = 'basic' | 'happy' | 'sleepy' | 'surprised';
const faces: Record<Model, Record<Mood, Extra>> = {
  boy: { basic: 'boy-basic', happy: 'boy-excited', sleepy: 'boy-sleepy', surprised: 'boy-flustered' },
  girl: { basic: 'girl-basic', happy: 'girl-smile', sleepy: 'girl-wink', surprised: 'girl-surprised' },
};

/** A character's face, used for profiles and speech: the traveller's, the chibi's, or the pixel-art expression sheet's. */
export function Portrait({ model, look, mood = 'basic', size = 40 }: { model?: Model; look?: Look | null; mood?: Mood; size?: number }) {
  if (look?.base === 'travel' || (!look && !model)) return <TravelFace look={look} size={size} />;
  if (look?.base === 'chibi') return <ChibiFace look={look} size={size} />;
  const m: Model = look?.base === 'girl' ? 'girl' : look?.base === 'boy' ? 'boy' : model ?? 'boy';
  return <Image accessibilityLabel="캐릭터 얼굴" source={extras[faces[m][mood]]} style={{ width: size, height: size }} />;
}
