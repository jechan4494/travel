import { Image, Platform } from 'react-native';
import { SvgXml } from 'react-native-svg';
import type { Avatar } from '@/types/adventure';
import { dataUri, frameSvg } from '../characters';
import type { Pose } from '../motion';

/** Still frame of a character for lists and the customisation preview. */
export function AvatarView({ avatar, pose = 'idle', size = 1 }: { avatar: Avatar; pose?: Pose; size?: number }) {
  const xml = frameSvg(avatar, pose, 0);
  if (Platform.OS === 'web') return <Image accessibilityLabel="캐릭터" source={{ uri: dataUri(xml) }}
    style={{ width: 48 * size, height: 60 * size }} />;
  return <SvgXml xml={xml} width={48 * size} height={60 * size} />;
}
