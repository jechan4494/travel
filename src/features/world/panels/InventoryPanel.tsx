import { useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { member, placeName } from '@/types/adventure';
import { dex, stamps } from '../dex';
import { useGame } from '../game';
import { extras, type Extra } from '../sprite-assets';
import { Card, P, font, g } from '../ui';

type Slot = { icon: Extra; name: string; count: number; hint: string };

/** 🎒 Inventory: everything the trip has collected so far, as item slots from the couple's icon sheet. */
export function InventoryPanel() {
  const game = useGame();
  const [picked, pick] = useState<Slot | null>(null);
  if (!game.ready) return <P soft>여행을 선택하면 가방이 열려요.</P>;
  const { data } = game.ready;
  const kinds = (k: string) => data.experiences.filter(e => e.kind === k);
  const cafes = data.experiences.filter(e => e.saved_id && data.places.find(p => p.id === e.saved_id)?.category === 'cafe');
  const slots: Slot[] = [
    { icon: 'map', name: '여행 지도', count: data.places.filter(p => p.lat != null).length, hint: '지도에 저장한 장소' },
    { icon: 'backpack', name: '모험 가방', count: data.quests.filter(q => q.status === 'COMPLETED').length, hint: '완료한 퀘스트' },
    { icon: 'camera', name: '카메라', count: data.photos.length, hint: '함께 남긴 사진' },
    { icon: 'bowl', name: '맛집 그릇', count: dex(data.experiences, 'food').length, hint: '음식 도감에 오른 메뉴' },
    { icon: 'skewer', name: '먹방 기록', count: kinds('food').length, hint: '음식 기록 전체' },
    { icon: 'drink', name: '카페 컵', count: cafes.length, hint: '카페에서 남긴 기록' },
    { icon: 'binoculars', name: '망원경', count: dex(data.experiences, 'sight').length, hint: '관광 도감에 오른 활동' },
    { icon: 'bag', name: '쇼핑백', count: kinds('shop').length, hint: '산 물건 기록' },
    { icon: 'suitcase', name: '캐리어', count: stamps(data).length, hint: '스탬프를 찍은 장소' },
  ];
  const purchases = kinds('shop').filter(e => e.title);
  return <>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {slots.map(s => (
        <Pressable key={s.icon} accessibilityRole="button" accessibilityLabel={`${s.name} ${s.count}개`} onPress={() => pick(s)}
          style={{ width: 92, alignItems: 'center', padding: 6, borderRadius: 12, backgroundColor: s.count ? '#FFF7E0' : '#F1EBE2',
            borderWidth: 3, borderColor: picked?.icon === s.icon ? g.butter : '#4E3D55' }}>
          <Image source={extras[s.icon]} style={{ width: 48, height: 48, opacity: s.count ? 1 : 0.35 }} />
          <Text style={{ fontFamily: font, color: g.ink, fontSize: 12 }}>{s.name}</Text>
          <Text style={{ position: 'absolute', right: 6, top: 4, fontFamily: font, color: '#B07A00', fontSize: 13 }}>×{s.count}</Text>
        </Pressable>
      ))}
    </View>
    {picked && <Card tone="butter"><P bold>{picked.name} ×{picked.count}</P><P soft>{picked.hint}</P></Card>}
    <Text style={{ fontFamily: font, fontSize: 17, color: g.ink }}>🛍️ 산 물건</Text>
    {!purchases.length && <P soft>쇼핑 기록을 남기면 여기에 쌓여요.</P>}
    {purchases.map(e => <Card key={e.id}>
      <P bold>{e.title}{e.amount != null ? `  ·  ${Number(e.amount).toLocaleString('ko-KR')} ${e.currency}` : ''}</P>
      <P soft>{e.saved_id ? '📍 ' + placeName(data, e.saved_id) + ' · ' : ''}{member(data, e.user_id)}</P>
    </Card>)}
  </>;
}
