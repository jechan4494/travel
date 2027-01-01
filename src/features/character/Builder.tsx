import { feel } from '@/lib/haptics';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Text } from '@/components/Text';
import { Icon } from '@/components/Icon';
import { CharacterSprite } from '@/features/world/CharacterSprite';
import { color, radius, spacing, type } from '@/theme/tokens';
import { accents, catalog, valueOf, type Slot } from './catalog';
import { ChibiFace, usePictureId, type ChibiAction } from './ChibiView';
import { characterSvg } from './svg';
import { clean, complete, presets, randomLook, savable, type Known, type Look } from './look';
import { SvgXml } from 'react-native-svg';

const groups: { title: string; slots: { slot: Slot; label: string }[] }[] = [
  { title: '종류', slots: [{ slot: 'kind', label: '누구로 여행할까요?' }, { slot: 'fur', label: '털 색' }] },
  { title: '얼굴', slots: [{ slot: 'skin', label: '피부' }, { slot: 'face', label: '표정' }] },
  { title: '머리', slots: [{ slot: 'hair', label: '헤어 스타일' }, { slot: 'hairColor', label: '머리 색' }] },
  { title: '옷', slots: [{ slot: 'top', label: '상의' }, { slot: 'topColor', label: '상의 색' }, { slot: 'bottom', label: '하의' },
    { slot: 'bottomColor', label: '하의 색' }, { slot: 'shoes', label: '신발' }] },
  { title: '소품', slots: [{ slot: 'hat', label: '모자' }, { slot: 'accessory', label: '액세서리' }, { slot: 'bag', label: '가방' }] },
];
/** Parts only people have, and only animals. */
const human: Slot[] = ['skin', 'hair', 'hairColor'], animal: Slot[] = ['fur'];
const tick = () => feel('tick');

/** Live preview that can idle or walk, with the name tag as others will see it. Tap the character and it reacts. */
export function Preview({ look, name, size = 1.3, cheer }: { look: Look; name?: string; size?: number; cheer?: boolean }) {
  const [action, setAction] = useState<ChibiAction>('idle');
  const [poke, setPoke] = useState<ChibiAction | null>(null);
  const accent = look.accent ?? accents[0]!;
  const react = () => {
    tick();
    const next: ChibiAction = poke === 'jump' ? 'celebrate' : 'jump';
    setPoke(next);
    setTimeout(() => setPoke(null), 1100);
  };
  return (
    <View style={{ alignItems: 'center', gap: spacing.sm }}>
      <Pressable accessibilityRole="button" accessibilityLabel="캐릭터 쓰다듬기" onPress={react}
        style={{ backgroundColor: color.primarySoft, borderRadius: radius.xl, paddingHorizontal: spacing.xl, paddingTop: spacing.lg,
          alignItems: 'center', width: '100%', overflow: 'hidden' }}>
        <View style={{ position: 'absolute', bottom: -60, width: 300, height: 120, borderRadius: 150, backgroundColor: '#CDEBDB' }} />
        <CharacterSprite who={look.base === 'girl' ? 'girl' : 'boy'} look={look} action={cheer ? 'celebrate' : poke ?? action} facing="right" scale={size} />
        {!!name && <View style={{ marginTop: -6, marginBottom: spacing.md, flexDirection: 'row', alignItems: 'center', gap: 5,
          backgroundColor: color.surface, borderRadius: 10, paddingHorizontal: 10, height: 26 }}>
          <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: accent }} />
          <Text style={{ color: color.text, fontSize: 13, fontWeight: '700' }}>{name}</Text>
        </View>}
      </Pressable>
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 4, padding: 4, borderRadius: radius.md, backgroundColor: color.sunken }}>
        {(['idle', 'walk', 'jump', 'celebrate'] as const).map(a => <Pressable key={a} accessibilityRole="tab"
          accessibilityState={{ selected: action === a }} onPress={() => setAction(a)}
          style={{ paddingHorizontal: 14, height: 44, borderRadius: radius.sm, justifyContent: 'center',
            backgroundColor: action === a ? color.surface : 'transparent' }}>
          <Text style={{ color: action === a ? color.text : color.muted, fontWeight: '700', fontSize: 13 }}>
            {{ idle: '가만히', walk: '걷기', jump: '점프', celebrate: '환호' }[a]}</Text>
        </Pressable>)}
      </View>
    </View>
  );
}

function Swatch({ hex, on, label, onPress }: { hex: string; on: boolean; label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked: on }} onPress={onPress}
    style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: hex, borderWidth: on ? 3 : 1,
      borderColor: on ? color.primary : 'rgba(0,0,0,0.08)', alignItems: 'center', justifyContent: 'center' }}>
    {on && <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: color.surface, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name="check" size={12} color={color.primaryInk} active /></View>}
  </Pressable>;
}

/** A small preview of one item on the current look, so choices are pictures, not words. */
function Thumb({ look, slot, id, on, label, onPress }: { look: Look; slot: Slot; id: string; on: boolean; label: string;
  onPress: () => void }) {
  const picture = usePictureId();
  const worn = { ...complete(look), [slot]: id };
  const xml = characterSvg(slot === 'kind' ? { ...worn, fur: undefined, hat: 'none' } as Look : worn, { shadow: false, id: picture });
  const box = slot === 'shoes' || slot === 'bottom' ? '32 84 64 36' : slot === 'top' ? '24 68 80 46' : slot === 'bag' ? '10 2 116 118' : '14 -4 100 86';
  return <Pressable accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked: on }} onPress={onPress}
    style={{ width: 74, alignItems: 'center', gap: 2, padding: 5, borderRadius: radius.md, borderWidth: 2,
      borderColor: on ? color.primary : 'transparent', backgroundColor: on ? color.primarySoft : color.surface }}>
    <SvgXml xml={xml.replace('viewBox="0 0 128 128"', `viewBox="${box}"`)} width={60} height={48} />
    <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: '700', color: on ? color.primaryInk : color.muted }}>{label}</Text>
  </Pressable>;
}

/**
 * Character editor. Presets on top (the two pixel characters and the layered one), then every part of the
 * layered character with a live preview. Gender is never used here: any look suits anyone.
 */
export function Builder({ look, onChange, name, cheer, known = null }: { look: Look; onChange: (look: Look) => void; name?: string; cheer?: boolean;
  /** What the server can save; anything else is not offered. */ known?: Known }) {
  const [group, setGroup] = useState(0);
  const [history, setHistory] = useState<Look[]>([]);
  const chibi = look.base === 'chibi';
  const full = complete(look);
  // Every change remembers the look before it, so a regretted tap is one undo away.
  const change = (next: Look) => { setHistory(h => [...h.slice(-19), look]); onChange(next); };
  const offered = (slot: Slot) => known ? catalog[slot].filter(p => known[slot]?.includes(p.id)) : catalog[slot];
  const mine = (slot: Slot) => offered(slot).length > 0 && !(full.kind === 'human' ? animal : human).includes(slot);
  const tabs = groups.map(g => ({ ...g, slots: g.slots.filter(s => mine(s.slot)) })).filter(g => g.slots.length > 0);
  const open = tabs[Math.min(group, tabs.length - 1)]!;
  // Another animal comes in its own coat.
  const set = (slot: Slot, id: string) => { tick(); change({ ...full, ...look, base: 'chibi', [slot]: id, ...(slot === 'kind' ? { fur: undefined } : {}) }); };
  const ready = presets.filter(p => Object.keys(savable(p.look, known)).length === Object.keys(clean(p.look)).length);
  const undo = () => { const prev = history[history.length - 1]; if (!prev) return; tick(); setHistory(h => h.slice(0, -1)); onChange(prev); };
  return (
    <View style={{ gap: spacing.lg }}>
      <Preview look={look} name={name} cheer={cheer} />
      <View style={{ flexDirection: 'row', gap: spacing.sm, justifyContent: 'center', flexWrap: 'wrap' }}>
        <Pressable accessibilityRole="button" onPress={() => { tick(); change(savable(randomLook(look), known)); }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 42, paddingHorizontal: 16, borderRadius: radius.md,
            backgroundColor: color.accent, borderBottomWidth: 3, borderBottomColor: '#E0B24F' }}>
          <Icon name="shuffle" size={18} color={color.accentInk} active /><Text style={{ fontWeight: '800', color: color.accentInk }}>랜덤 코디</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => { tick(); change({ ...savable(randomLook(look, Math.random, true), known), accent: look.accent }); }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 42, paddingHorizontal: 14, borderRadius: radius.md,
            backgroundColor: color.primarySoft }}>
          <Text style={{ fontWeight: '800', color: color.primaryInk }}>새 친구 뽑기</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="되돌리기" disabled={!history.length} onPress={undo}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 42, paddingHorizontal: 14, borderRadius: radius.md,
            backgroundColor: color.sunken, opacity: history.length ? 1 : 0.4 }}>
          <Icon name="undo" size={18} color={color.text} /><Text style={{ fontWeight: '700', color: color.text }}>되돌리기</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => { tick(); change({ base: 'chibi', accent: look.accent }); }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 42, paddingHorizontal: 14, borderRadius: radius.md,
            backgroundColor: color.sunken }}>
          <Text style={{ fontWeight: '700', color: color.muted }}>초기화</Text>
        </Pressable>
      </View>

      {ready.length > 0 && <View style={{ gap: spacing.sm }}>
        <Text style={{ color: color.text, ...type.heading }}>바로 고르기</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
          {ready.map(p => <Pressable key={p.label} accessibilityRole="button" accessibilityLabel={p.label + ' 고르기'}
            onPress={() => { tick(); change({ ...p.look, accent: look.accent }); }}
            style={{ width: 92, alignItems: 'center', gap: 2, paddingVertical: 8, borderRadius: radius.lg, backgroundColor: color.surface }}>
            <ChibiFace look={p.look} size={70} />
            <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: '700', color: color.text }}>{p.label}</Text>
          </Pressable>)}
        </ScrollView>
      </View>}

      <View style={{ gap: spacing.sm }}>
        <Text style={{ color: color.text, ...type.heading }}>그림체</Text>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          {catalog.base.map(b => {
            const on = look.base === b.id;
            const preview: Look = b.id === 'chibi' ? { ...full, base: 'chibi' } : { base: b.id as 'boy' | 'girl' };
            return <Pressable key={b.id} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={b.label}
              onPress={() => { tick(); change(b.id === 'chibi' ? { ...full, base: 'chibi', accent: look.accent } : { base: b.id as 'boy' | 'girl', accent: look.accent }); }}
              style={{ flex: 1, alignItems: 'center', padding: spacing.sm, borderRadius: radius.lg, borderWidth: 2,
                borderColor: on ? color.primary : 'transparent', backgroundColor: on ? color.primarySoft : color.surface }}>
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
            onPress={() => { tick(); change({ ...look, accent: a }); }} />)}
        </View>
      </View>

      {chibi && <>
        <View accessibilityRole="tablist" style={{ flexDirection: 'row', backgroundColor: color.sunken, borderRadius: radius.md, padding: 4 }}>
          {tabs.map((g, i) => <Pressable key={g.title} accessibilityRole="tab" accessibilityState={{ selected: open === g }}
            onPress={() => setGroup(i)} style={{ flex: 1, height: 44, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center',
              backgroundColor: open === g ? color.surface : 'transparent' }}>
            <Text style={{ fontWeight: '700', color: open === g ? color.text : color.muted }}>{g.title}</Text>
          </Pressable>)}
        </View>
        {open.slots.map(({ slot, label }) => <View key={slot} style={{ gap: spacing.xs }}>
          <Text style={{ color: color.muted, ...type.label }}>{label}</Text>
          {catalog[slot][0]?.value
            ? <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
              {offered(slot).map(p => <Swatch key={p.id} hex={valueOf(slot, p.id)!} label={label + ' ' + p.label}
                on={full[slot as keyof typeof full] === p.id} onPress={() => set(slot, p.id)} />)}
            </View>
            : <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
              {offered(slot).map(p => <Thumb key={p.id} look={look} slot={slot} id={p.id} label={p.label}
                on={full[slot as keyof typeof full] === p.id} onPress={() => set(slot, p.id)} />)}
            </ScrollView>}
        </View>)}
      </>}
    </View>
  );
}
