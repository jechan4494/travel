import { Image, View } from 'react-native';
import { Icon } from '@/components/Icon';
import { read } from '@/services/offline';
import { color } from '@/theme/tokens';
import type { Quest, Saved } from '@/types/adventure';
import { photoKey } from '../place-info';
import { categories } from '../places';
import { questArt, questTypes, typeOf } from '../quests';
import { extras, type Extra } from '../sprite-assets';

/**
 * A quest's picture: the destination's own photo once its place sheet has fetched one,
 * otherwise this mission's pixel-art item. A small badge keeps the quest type readable.
 */
export function QuestThumb({ quest, place, size = 52 }: { quest: Quest; place?: Saved; size?: number }) {
  const kind = typeOf(quest, place);
  const tint = place ? categories[place.category].color : color.secondary;
  const photo = place?.osm_ref ? read<string>(photoKey(place.osm_ref)) : undefined;
  const badge = Math.round(size * 0.4);
  return <View accessibilityLabel={questTypes[kind].label} style={{ width: size, height: size, borderRadius: size * 0.28,
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: place ? tint + '33' : color.secondarySoft }}>
    {photo ? <Image source={{ uri: photo }} resizeMode="cover" style={{ width: size, height: size }} />
      : <Image source={extras[questArt(quest.id, kind) as Extra]} style={{ width: size * 0.8, height: size * 0.8 }} />}
    <View style={{ position: 'absolute', right: 2, bottom: 2, width: badge, height: badge, borderRadius: badge / 2,
      alignItems: 'center', justifyContent: 'center', backgroundColor: tint, borderWidth: 1.5, borderColor: '#FFFFFF' }}>
      <Icon name={questTypes[kind].icon} size={Math.round(badge * 0.55)} color="#FFFFFF" active />
    </View>
  </View>;
}
