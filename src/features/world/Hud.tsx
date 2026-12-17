import { Pressable, Text, View } from 'react-native';
import { level } from '@/features/gamification/rules';
import type { Avatar } from '@/types/adventure';
import type { Panel } from './game';
import { AvatarView } from './panels/AvatarView';
import { Meter, font, g } from './ui';

export type Hero = { id: string; name: string; avatar: Avatar; xp: number | null; me: boolean; live: boolean };

/** Top of the screen: the two players' portraits with their own level and XP. */
export function PartyHud({ heroes, onPress }: { heroes: Hero[]; onPress: () => void }) {
  const shown = heroes.slice(0, 2);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="파티 보기" onPress={onPress}
      style={{ flexDirection: 'row', gap: 6, flexShrink: 1 }}>
      {shown.map(h => {
        const lv = h.xp == null ? null : level(h.xp);
        return (
          <View key={h.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,253,247,0.94)',
            borderRadius: 22, borderWidth: 2, borderColor: h.me ? g.butter : g.line, paddingLeft: 2, paddingRight: 10,
            paddingVertical: 2, minWidth: 0, flexShrink: 1 }}>
            <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: h.me ? g.butterSoft : g.pinkSoft,
              alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden' }}>
              <AvatarView avatar={h.avatar} pose={h.live ? 'walk' : 'idle'} size={0.78} />
            </View>
            <View style={{ gap: 2, minWidth: 64, flexShrink: 1 }}>
              <Text numberOfLines={1} style={{ color: g.ink, fontFamily: font, fontSize: 13 }}>
                {h.name}{h.live ? ' 📡' : ''}</Text>
              {lv ? <>
                <Text style={{ color: '#C98A00', fontFamily: font, fontSize: 11 }}>Lv.{lv.rank} · {lv.points}/500</Text>
                <Meter value={lv.fraction} color={h.me ? g.butter : g.pink} />
              </> : <Text style={{ color: g.soft, fontSize: 10 }}>로그인하면 레벨이 쌓여요</Text>}
            </View>
          </View>
        );
      })}
      {heroes.length > 2 && <View style={{ justifyContent: 'center' }}>
        <Text style={{ fontFamily: font, color: g.ink }}>+{heroes.length - 2}</Text></View>}
    </Pressable>
  );
}

const tabs = [
  { id: 'home', emoji: '🌏', label: '탐험', match: ['home', 'place'] },
  { id: 'quests', emoji: '📜', label: '퀘스트', match: ['quests', 'quest-edit'] },
  { id: 'dex', emoji: '📖', label: '도감', match: ['dex', 'replay'] },
  { id: 'memories', emoji: '💌', label: '추억', match: ['memories', 'record'] },
] as const;

/** Bottom game menu, part of the sheet header so the map keeps the rest of the screen. */
export function Dock({ panel, badge, disabled, onOpen }: {
  panel: Panel; badge: number; disabled: boolean; onOpen: (panel: Panel) => void;
}) {
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 6 }}>
      {tabs.map(t => {
        const active = (t.match as readonly string[]).includes(panel.type);
        const off = disabled && t.id !== 'home';
        return (
          <Pressable key={t.id} accessibilityRole="tab" accessibilityLabel={t.label} accessibilityState={{ selected: active, disabled: off }}
            disabled={off} onPress={() => onOpen({ type: t.id } as Panel)}
            style={({ pressed }) => ({ flex: 1, alignItems: 'center', paddingVertical: 6, borderRadius: 16,
              backgroundColor: active ? g.butterSoft : 'transparent', borderWidth: 2, borderColor: active ? g.butter : 'transparent',
              opacity: off ? 0.35 : 1, transform: [{ scale: pressed ? 0.92 : active ? 1.04 : 1 }] })}>
            <Text style={{ fontSize: 22 }}>{t.emoji}</Text>
            <Text style={{ fontFamily: font, fontSize: 12, color: active ? '#B07A00' : g.ink }}>{t.label}</Text>
            {t.id === 'quests' && badge > 0 && <View style={{ position: 'absolute', top: 2, right: '22%', backgroundColor: g.pink,
              borderRadius: 9, minWidth: 18, height: 18, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
              <Text style={{ color: '#FFF', fontSize: 10, fontWeight: '900' }}>{badge}</Text>
            </View>}
          </Pressable>
        );
      })}
    </View>
  );
}
