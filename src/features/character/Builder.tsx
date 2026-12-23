import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Icon } from '@/components/Icon';
import { CharacterSprite } from '@/features/world/CharacterSprite';
import { color, radius, spacing, type } from '@/theme/tokens';
import { accents, catalog, valueOf, type Slot } from './catalog';
import { ChibiFace, type ChibiAction } from './ChibiView';
import { characterSvg } from './svg';
import { complete, randomLook, type Look } from './look';
import { SvgXml } from 'react-native-svg';

const groups: { title: string; slots: { slot: Slot; label: string }[] }[] = [
  { title: '얼굴', slots: [{ slot: 'skin', label: '피부' }, { slot: 'face', label: '표정' }] },
  { title: '머리', slots: [{ slot: 'hair', label: '헤어 스타일' }, { slot: 'hairColor', label: '머리 색' }] },
  { title: '옷', slots: [{ slot: 'top', label: '상의' }, { slot: 'topColor', label: '상의 색' }, { slot: 'bottom', label: '하의' },
    { slot: 'bottomColor', label: '하의 색' }, { slot: 'shoes', label: '신발' }] },
  { title: '소품', slots: [{ slot: 'hat', label: '모자' }, { slot: 'accessory', label: '액세서리' }, { slot: 'bag', label: '가방' }] },
];
const tick = () => void Haptics.selectionAsync().catch(() => {});

/** Live preview that can idle or walk, with the name tag as others will see it. */
export function Preview({ look, name, size = 1.3 }: { look: Look; name?: string; size?: number }) {
  const [action, setAction] = useState<ChibiAction>('idle');
  const accent = look.accent ?? accents[0]!;
  return (
    <View style={{ alignItems: 'center', gap: 6 }}>
      <View style={{ backgroundColor: color.accentSoft, borderRadius: radius.xl, paddingHorizontal: spacing.xl, paddingTop: spacing.md,
        alignItems: 'center', width: '100%' }}>
        <CharacterSprite who={look.base === 'girl' ? 'girl' : 'boy'} look={look} action={action} facing="right" scale={size} />
        {!!name && <Text style={{ marginTop: -6, marginBottom: spacing.sm, color: color.text, fontFamily: 'Jua', fontSize: 14,
          backgroundColor: color.surface, borderWidth: 2, borderColor: accent, borderRadius: 9, paddingHorizontal: 8, overflow: 'hidden' }}>
          {name}</Text>}
      </View>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {(['idle', 'walk', 'jump', 'celebrate'] as const).map(a => <Pressable key={a} accessibilityRole="button"
          accessibilityState={{ selected: action === a }} onPress={() => setAction(a)}
          style={{ paddingHorizontal: 12, height: 34, borderRadius: radius.pill, justifyContent: 'center',
            backgroundColor: action === a ? color.secondary : color.surface, borderWidth: 1, borderColor: color.line }}>
          <Text style={{ color: color.text, fontWeight: '800', fontSize: 13 }}>
            {{ idle: '가만히', walk: '걷기', jump: '점프', celebrate: '환호' }[a]}</Text>
        </Pressable>)}
      </View>
    </View>
  );
}

function Swatch({ hex, on, label, onPress }: { hex: string; on: boolean; label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked: on }} onPress={onPress}
    style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: hex, borderWidth: on ? 3 : 1.5,
      borderColor: on ? color.text : color.line, alignItems: 'center', justifyContent: 'center' }}>
    {on && <Icon name="check" size={16} color={color.text} active />}
  </Pressable>;
}

/** A small preview of one item on the current look, so choices are pictures, not words. */
function Thumb({ look, slot, id, on, label, onPress }: { look: Look; slot: Slot; id: string; on: boolean; label: string;
  onPress: () => void }) {
  const xml = characterSvg({ ...complete(look), [slot]: id }, { shadow: false });
  const box = slot === 'shoes' || slot === 'bottom' ? '24 70 80 50' : slot === 'top' || slot === 'bag' ? '20 52 88 64' : '20 0 88 88';
  return <Pressable accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked: on }} onPress={onPress}
    style={{ width: 72, alignItems: 'center', gap: 2, padding: 4, borderRadius: radius.md, borderWidth: on ? 2.5 : 1,
      borderColor: on ? color.primary : color.line, backgroundColor: on ? color.primarySoft : color.surface }}>
    <SvgXml xml={xml.replace('viewBox="0 0 128 128"', `viewBox="${box}"`)} width={60} height={48} />
    <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: '800', color: color.text }}>{label}</Text>
  </Pressable>;
}

/**
 * Character editor. Presets on top (the two pixel characters and the layered one), then every part of the
 * layered character with a live preview. Gender is never used here: any look suits anyone.
 */
export function Builder({ look, onChange, name }: { look: Look; onChange: (look: Look) => void; name?: string }) {
  const [group, setGroup] = useState(0);
  const chibi = look.base === 'chibi';
  const full = complete(look);
  const set = (slot: Slot, id: string) => { tick(); onChange({ ...full, ...look, base: 'chibi', [slot]: id }); };
  return (
    <View style={{ gap: spacing.lg }}>
      <Preview look={look} name={name} />
      <View style={{ flexDirection: 'row', gap: spacing.sm, justifyContent: 'center', flexWrap: 'wrap' }}>
        <Pressable accessibilityRole="button" onPress={() => { tick(); onChange(randomLook(look)); }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 14, borderRadius: radius.pill,
            backgroundColor: color.accent }}>
          <Icon name="shuffle" size={18} color={color.text} active /><Text style={{ fontWeight: '900', color: color.text }}>랜덤 코디</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => { tick(); onChange({ base: 'chibi', accent: look.accent }); }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 14, borderRadius: radius.pill,
            backgroundColor: color.surface, borderWidth: 1, borderColor: color.lineStrong }}>
          <Icon name="undo" size={18} color={color.text} /><Text style={{ fontWeight: '800', color: color.text }}>초기화</Text>
        </Pressable>
      </View>

      <View style={{ gap: spacing.sm }}>
        <Text style={{ color: color.text, ...type.heading }}>기본 캐릭터</Text>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          {catalog.base.map(b => {
            const on = look.base === b.id;
            const preview: Look = b.id === 'chibi' ? { ...full, base: 'chibi' } : { base: b.id as 'boy' | 'girl' };
            return <Pressable key={b.id} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={b.label}
              onPress={() => { tick(); onChange(b.id === 'chibi' ? { ...full, base: 'chibi', accent: look.accent } : { base: b.id as 'boy' | 'girl', accent: look.accent }); }}
              style={{ flex: 1, alignItems: 'center', padding: spacing.sm, borderRadius: radius.lg, borderWidth: on ? 2.5 : 1,
                borderColor: on ? color.primary : color.line, backgroundColor: on ? color.primarySoft : color.surface }}>
              {b.id === 'chibi' ? <ChibiFace look={preview} size={56} />
                : <CharacterSprite who={b.id as 'boy' | 'girl'} action="idle" facing="front" scale={0.44} shadow={false} />}
              <Text style={{ fontSize: 12, fontWeight: '800', color: color.text }}>{b.id === 'chibi' ? '직접 꾸미기' : b.label}</Text>
            </Pressable>;
          })}
        </View>
        {!chibi && <Text style={{ color: color.muted, ...type.caption }}>기본 캐릭터는 그림체가 고정이에요. 옷과 머리를 바꾸려면 ‘직접 꾸미기’를 골라요.</Text>}
      </View>

      <View style={{ gap: spacing.sm }}>
        <Text style={{ color: color.text, ...type.heading }}>이름표 색</Text>
        <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
          {accents.map(a => <Swatch key={a} hex={a} label={'이름표 ' + a} on={(look.accent ?? accents[0]) === a}
            onPress={() => { tick(); onChange({ ...look, accent: a }); }} />)}
        </View>
      </View>

      {chibi && <>
        <View accessibilityRole="tablist" style={{ flexDirection: 'row', backgroundColor: color.surface, borderRadius: radius.pill, padding: 4,
          borderWidth: 1, borderColor: color.line }}>
          {groups.map((g, i) => <Pressable key={g.title} accessibilityRole="tab" accessibilityState={{ selected: group === i }}
            onPress={() => setGroup(i)} style={{ flex: 1, height: 38, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center',
              backgroundColor: group === i ? color.primary : 'transparent' }}>
            <Text style={{ fontWeight: '900', color: color.text }}>{g.title}</Text>
          </Pressable>)}
        </View>
        {groups[group]!.slots.map(({ slot, label }) => <View key={slot} style={{ gap: spacing.xs }}>
          <Text style={{ color: color.muted, ...type.label }}>{label}</Text>
          {catalog[slot][0]?.value
            ? <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
              {catalog[slot].map(p => <Swatch key={p.id} hex={valueOf(slot, p.id)!} label={label + ' ' + p.label}
                on={full[slot as keyof typeof full] === p.id} onPress={() => set(slot, p.id)} />)}
            </View>
            : <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
              {catalog[slot].map(p => <Thumb key={p.id} look={look} slot={slot} id={p.id} label={p.label}
                on={full[slot as keyof typeof full] === p.id} onPress={() => set(slot, p.id)} />)}
            </ScrollView>}
        </View>)}
      </>}
    </View>
  );
}
