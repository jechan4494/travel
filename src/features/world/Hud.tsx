import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { level } from '@/features/gamification/rules';
import type { Model } from './characters';
import { Portrait } from './panels/AvatarView';
import type { Stage } from './stage';
import { Meter, font, g } from './ui';

export type Hero = { id: string; name: string; model: Model; accent: string; xp: number | null; me: boolean; live: boolean };

/** Top of the screen: the couple's pixel faces with their own level and XP. */
export function PartyHud({ heroes, onPress }: { heroes: Hero[]; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="파티 보기" onPress={onPress}
      style={{ flexDirection: 'row', gap: 6, flexShrink: 1 }}>
      {heroes.slice(0, 2).map(h => {
        const lv = h.xp == null ? null : level(h.xp);
        return (
          <View key={h.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,253,247,0.92)',
            borderRadius: 18, borderWidth: 2, borderColor: h.accent, paddingLeft: 3, paddingRight: 10, paddingVertical: 3,
            minWidth: 0, flexShrink: 1 }}>
            <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: h.me ? g.butterSoft : g.pinkSoft,
              alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 2, borderColor: '#4E3D55' }}>
              <Portrait model={h.model} mood={h.live ? 'happy' : 'basic'} size={38} />
            </View>
            <View style={{ gap: 2, minWidth: 64, flexShrink: 1 }}>
              <Text numberOfLines={1} style={{ color: g.ink, fontFamily: font, fontSize: 13 }}>{h.name}{h.live ? ' 📡' : ''}</Text>
              {lv ? <>
                <Text style={{ color: '#C98A00', fontFamily: font, fontSize: 11 }}>Lv.{lv.rank} · {lv.points}/500</Text>
                <Meter value={lv.fraction} color={h.me ? g.butter : g.pink} />
              </> : <Text style={{ color: g.soft, fontSize: 10 }}>로그인하면 레벨이 쌓여요</Text>}
            </View>
          </View>
        );
      })}
    </Pressable>
  );
}

/** Travel simulation controls, shown only while the pair is walking somewhere. */
export function SimControls({ stage, top }: { stage: Stage; top: number }) {
  const [state, setState] = useState({ simulating: false, speed: 1 });
  useEffect(() => stage.subscribe(f => setState(s => (s.simulating === f.simulating && s.speed === f.speed
    ? s : { simulating: f.simulating, speed: f.speed }))), [stage]);
  if (!state.simulating) return null;
  const chip = (label: string, on: boolean, press: () => void, hint: string) => (
    <Pressable key={label} accessibilityRole="button" accessibilityLabel={hint} onPress={press}
      style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, backgroundColor: on ? g.butter : 'rgba(255,255,255,0.9)',
        borderWidth: 2, borderColor: on ? '#E3AE33' : g.line }}>
      <Text style={{ fontFamily: font, color: g.ink, fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', top, left: 0, right: 0, alignItems: 'center' }}>
      <View style={{ flexDirection: 'row', gap: 6, backgroundColor: 'rgba(78,61,85,0.82)', padding: 6, borderRadius: 16 }}>
        <Text style={{ fontFamily: font, color: '#FFF', alignSelf: 'center', paddingHorizontal: 4 }}>🧭 이동 연출</Text>
        {chip('1×', state.speed === 1, () => stage.setSpeed(1), '보통 속도')}
        {chip('2×', state.speed === 2, () => stage.setSpeed(2), '두 배 속도')}
        {chip('4×', state.speed === 4, () => stage.setSpeed(4), '네 배 속도')}
        {chip('⏭', false, () => stage.skip(), '도착으로 건너뛰기')}
        {chip('✖', false, () => stage.stop(), '이동 취소')}
      </View>
    </View>
  );
}
