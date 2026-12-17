import { Image } from 'react-native';
import type { Model } from '../characters';
import { extras, type Extra } from '../sprite-assets';

export type Mood = 'basic' | 'happy' | 'sleepy' | 'surprised';
const faces: Record<Model, Record<Mood, Extra>> = {
  boy: { basic: 'boy-basic', happy: 'boy-excited', sleepy: 'boy-sleepy', surprised: 'boy-flustered' },
  girl: { basic: 'girl-basic', happy: 'girl-smile', sleepy: 'girl-wink', surprised: 'girl-surprised' },
};

/** Pixel-art face from the couple's expression sheet, used for profiles and speech. */
export function Portrait({ model, mood = 'basic', size = 40 }: { model: Model; mood?: Mood; size?: number }) {
  return <Image accessibilityLabel={model === 'boy' ? '정찬 얼굴' : '여자친구 얼굴'} source={extras[faces[model][mood]]}
    style={{ width: size, height: size }} />;
}
