import { feel } from '@/lib/haptics';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Image, Pressable, ScrollView, View, useWindowDimensions, type ScrollViewInstance } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { Text } from '@/components/Text';
import { Icon } from '@/components/Icon';
import { CharacterSprite } from '@/features/world/CharacterSprite';
import type { Action, Facing } from '@/features/world/character-anim';
import { color, radius, spacing, type } from '@/theme/tokens';
import { accents, catalog, valueOf, type Slot } from './catalog';
import { ChibiFace } from './ChibiView';
import { characterSvg } from './svg';
import { clean, complete, presets, randomLook, savable, type Known, type Look } from './look';
import { characters } from './travel/assets';
import { appearanceOf, characterIds, getAppearance } from './travel/appearance';

type Group = { title: string; slots: { slot: Slot; label: string }[] };
const parts: Group[] = [
  { title: '종류', slots: [{ slot: 'kind', label: '누구로 여행할까요?' }, { slot: 'fur', label: '털 색' }] },
  { title: '얼굴', slots: [{ slot: 'face', label: '표정' }, { slot: 'skin', label: '피부' }] },
  { title: '머리', slots: [{ slot: 'hairColor', label: '머리 색' }, { slot: 'hair', label: '헤어 스타일' }] },
  { title: '상의', slots: [{ slot: 'topColor', label: '상의 색' }, { slot: 'top', label: '상의' }] },
  { title: '하의', slots: [{ slot: 'bottomColor', label: '하의 색' }, { slot: 'bottom', label: '하의' }, { slot: 'shoes', label: '신발' }] },
  { title: '소품', slots: [{ slot: 'hat', label: '모자' }, { slot: 'accessory', label: '액세서리' }, { slot: 'bag', label: '가방' }] },
];
/** Parts only people have, and only animals. */
const human: Slot[] = ['skin', 'hair', 'hairColor'], animal: Slot[] = ['fur'];
const tick = () => feel('tick');
const floor = '#E6EFEA', ground = '#D5E4DC';

/** Touched, the character hops, then cheers. */
function usePoke() {
  const [poke, setPoke] = useState<'jump' | 'celebrate' | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const react = () => {
    tick();
    clearTimeout(timer.current);
    setPoke(poke === 'jump' ? 'celebrate' : 'jump');
    timer.current = setTimeout(() => setPoke(null), 1250);
  };
  return [poke, react] as const;
}

function NameTag({ name, accent }: { name: string; accent: string }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: color.surface, borderRadius: 10, paddingHorizontal: 10, height: 26 }}>
    <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: accent }} />
    <Text numberOfLines={1} style={{ color: color.text, fontSize: 13, fontWeight: '700', maxWidth: 180 }}>{name}</Text>
  </View>;
}

/** The character with its name tag, as others see it. Tap it and it reacts. */
export function Preview({ look, name, size = 1.3, cheer }: { look: Look; name?: string; size?: number; cheer?: boolean }) {
  const [poke, react] = usePoke();
  return <Pressable accessibilityRole="button" accessibilityLabel="캐릭터 쓰다듬기" onPress={react}
    style={{ backgroundColor: floor, borderRadius: radius.xl, paddingVertical: spacing.md, alignItems: 'center', width: '100%', overflow: 'hidden' }}>
    <View style={{ position: 'absolute', bottom: -70, width: 360, height: 130, borderRadius: 180, backgroundColor: ground }} />
    <CharacterSprite who={look.base === 'girl' ? 'girl' : 'boy'} look={look} action={cheer ? 'celebrate' : poke ?? 'idle'} facing="front" scale={size} />
    {!!name && <NameTag name={name} accent={look.accent ?? accents[0]!} />}
  </Pressable>;
}

const turns: [Facing, string][] = [['front', '정면'], ['right', '오른쪽'], ['back', '뒤'], ['left', '왼쪽']];
const moves: [Action, string][] = [['idle', '대기'], ['walk', '걷기'], ['jump', '점프'], ['celebrate', '환호']];

/** A row of a few choices, one of them on. */
function Segments<T extends string>({ items, value, onPick, height = 36, size = 12, name }: { items: [T, string][]; value: T; onPick: (value: T) => void; height?: number; size?: number; name: string }) {
  return <View accessibilityRole="radiogroup" accessibilityLabel={name} style={{ flex: 1, flexDirection: 'row', backgroundColor: color.sunken, borderRadius: radius.md, padding: 2 }}>
    {items.map(([id, label]) => <Pressable key={id} accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked: value === id }} onPress={() => onPick(id)} hitSlop={{ top: 6, bottom: 6 }}
      style={{ flex: 1, height, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md - 2, backgroundColor: value === id ? color.surface : 'transparent' }}>
      <Text numberOfLines={1} style={{ fontSize: size, fontWeight: value === id ? '800' : '600', color: value === id ? color.primaryInk : color.muted }}>{label}</Text>
    </Pressable>)}
  </View>;
}

/** A round control on the stage, always with its word under it. */
function Control({ icon, label, onPress, on = false, off = false }: { icon: string; label: string; onPress: () => void; on?: boolean; off?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: off, selected: on }} disabled={off} onPress={onPress}
    style={({ pressed }) => ({ width: 64, minHeight: 60, alignItems: 'center', justifyContent: 'center', gap: 3, opacity: off ? 0.35 : pressed ? 0.6 : 1 })}>
    <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? color.primary : color.surface }}>
      <Icon name={icon} size={19} color={on ? color.onPrimary : color.text} /></View>
    <Text style={{ fontSize: 11, fontWeight: '700', color: color.text }}>{label}</Text>
  </Pressable>;
}

function Swatch({ hex, on, label, onPress }: { hex: string; on: boolean; label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked: on }} onPress={onPress}
    style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 2, borderColor: on ? color.primary : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
    <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: hex, borderWidth: 1, borderColor: 'rgba(30,35,64,0.12)', alignItems: 'center', justifyContent: 'center' }}>
      {on && <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: color.surface, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="check" size={12} color={color.primaryInk} active /></View>}
    </View>
  </Pressable>;
}

/** One choice as a picture with its name. */
function Tile({ label, say = label, on, width, role = 'radio', onPress, children }: { label: string; say?: string; on: boolean; width: number; role?: 'radio' | 'button'; onPress: () => void; children: ReactNode }) {
  return <Pressable accessibilityRole={role} accessibilityLabel={say} accessibilityState={role === 'radio' ? { checked: on } : undefined} onPress={onPress}
    style={({ pressed }) => ({ width, alignItems: 'center', gap: 4, paddingTop: 8, paddingBottom: 8, borderRadius: radius.md, borderWidth: 2,
      borderColor: on ? color.primary : color.line, backgroundColor: on ? color.primarySoft : color.surface, opacity: pressed ? 0.7 : 1 })}>
    {children}
    <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '700', color: on ? color.primaryInk : color.text, paddingHorizontal: 2 }}>{label}</Text>
  </Pressable>;
}

/** What part of the figure a choice is about. */
const close: Partial<Record<Slot, string>> = { shoes: '42 92 44 30', bottom: '37 80 54 40', top: '33 54 62 44', bag: '14 28 104 94', kind: '29 1 70 56', accessory: '33 13 62 50' };
function Thumb({ look, slot, id }: { look: Look; slot: Slot; id: string }) {
  const worn = { ...complete(look), [slot]: id };
  // Nothing in the way of what is being chosen.
  const shown = (slot === 'kind' ? { ...worn, fur: undefined, hat: 'none' } : slot === 'hair' || slot === 'face' || slot === 'accessory' ? { ...worn, hat: 'none' } : slot === 'top' ? { ...worn, bag: 'none' } : worn) as Look;
  const xml = characterSvg(shown, { shadow: false });
  return <SvgXml xml={xml.replace('viewBox="0 0 128 128"', `viewBox="${close[slot] ?? '26 0 76 60'}"`)} width={66} height={52} />;
}

/**
 * Character editor. The character stays on its stage while the choices below it scroll, so every tap is seen at once.
 * Fills the room it is given; whoever shows it keeps the save button. Gender is never used here: any look suits anyone.
 */
export function Builder({ look, onChange, name, cheer, known = null }: { look: Look; onChange: (look: Look) => void; name?: string; cheer?: boolean;
  /** What the server can save; anything else is not offered. */ known?: Known }) {
  const window = useWindowDimensions();
  const [tab, setTab] = useState('캐릭터');
  const [history, setHistory] = useState<Look[]>([]);
  const [turn, setTurn] = useState<Facing>('front');
  const [move, setMove] = useState<Action>('idle');
  const [again, setAgain] = useState(0);
  const [poke, react] = usePoke();
  const list = useRef<ScrollViewInstance>(null);
  const chibi = look.base === 'chibi';
  const travel = look.base === 'travel';
  const full = complete(look), worn = appearanceOf(look);
  // Every change remembers the look before it, so a regretted tap is one undo away.
  const change = (next: Look) => { tick(); setHistory(h => [...h.slice(-19), look]); onChange(next); };
  const offered = (slot: Slot) => known ? catalog[slot].filter(p => known[slot]?.includes(p.id)) : catalog[slot];
  const mine = (slot: Slot) => offered(slot).length > 0 && !(full.kind === 'human' ? animal : human).includes(slot);
  const groups = chibi ? parts.map(g => ({ ...g, slots: g.slots.filter(s => mine(s.slot)) })).filter(g => g.slots.length > 0) : [];
  const travellers = offered('base').some(b => b.id === 'travel') ? offered('characterId').map(c => characterIds.find(id => id === c.id)!) : [];
  const tabs = ['캐릭터', ...(chibi ? ['추천'] : []), ...groups.map(g => g.title), '이름표'];
  const shown = tabs.includes(tab) ? tab : '캐릭터';
  const group = groups.find(g => g.title === shown);
  // Another animal comes in its own coat.
  const set = (slot: Slot, id: string) => change({ ...full, ...look, base: 'chibi', [slot]: id, ...(slot === 'kind' ? { fur: undefined } : {}) });
  const ready = presets.filter(p => Object.keys(savable(p.look, known)).length === Object.keys(clean(p.look)).length);
  // Only the picture changes: what was dressed on the other characters stays with the look.
  const wear = (id: typeof worn.id, gender: typeof worn.gender) => change({ ...look, base: 'travel', characterId: id, appearanceGender: gender });
  const surprise = () => {
    if (!travel) { change(savable(randomLook(look), known)); return; }
    const others = travellers.filter(id => id !== worn.id);
    if (others.length) wear(others[Math.floor(Math.random() * others.length)]!, Math.random() < 0.5 ? 'male' : 'female');
  };
  const undo = () => { const prev = history[history.length - 1]; if (!prev) return; tick(); setHistory(h => h.slice(0, -1)); onChange(prev); };
  const open = (title: string) => { setTab(title); list.current?.scrollTo({ y: 0, animated: false }); };

  const room = Math.min(window.width, 600) - spacing.lg * 2, columns = room < 300 ? 3 : room < 480 ? 4 : 5;
  const tile = Math.floor((room - spacing.sm * (columns - 1)) / columns);
  const stage = Math.round(Math.max(156, Math.min(270, window.height * 0.3)));
  const grid = { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm } as const;
  const heading = (text: string) => <Text style={{ color: color.text, ...type.heading }}>{text}</Text>;
  return (
    <View style={{ flex: 1 }}>
      <View style={{ height: stage, backgroundColor: floor, alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden' }}>
        <View style={{ position: 'absolute', bottom: -stage * 0.35, width: 520, height: stage * 0.72, borderRadius: 260, backgroundColor: ground }} />
        <Pressable accessibilityRole="button" accessibilityLabel="캐릭터 쓰다듬기" onPress={react} style={{ alignItems: 'center', paddingBottom: 10 }}>
          <CharacterSprite key={again} who={look.base === 'girl' ? 'girl' : 'boy'} look={look} action={cheer ? 'celebrate' : poke ?? move} facing={turn} scale={(stage - 44) / 128} />
          {!!name && <NameTag name={name} accent={look.accent ?? accents[0]!} />}
        </Pressable>
        <View style={{ position: 'absolute', left: 6, top: 8 }}><Control icon="undo" label="되돌리기" off={!history.length} onPress={undo} /></View>
        <View style={{ position: 'absolute', right: 6, top: 8 }}><Control icon="shuffle" label={travel ? '랜덤' : '랜덤 코디'} onPress={surprise} /></View>
      </View>
      <View style={{ flexDirection: 'row', gap: 6, paddingHorizontal: spacing.sm, paddingTop: spacing.sm, width: '100%', maxWidth: 600, alignSelf: 'center' }}>
        <Segments name="방향" items={turns} value={turn} onPick={to => { tick(); setTurn(to); }} />
        {/* A jump or cheer plays once; tapping it again plays it again. */}
        <Segments name="동작" items={moves} value={move} onPick={to => { tick(); setMove(to); if (to === move) setAgain(again + 1); }} />
      </View>

      <View style={{ borderBottomWidth: 1, borderColor: color.line, backgroundColor: color.bg }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" contentContainerStyle={{ paddingHorizontal: spacing.sm, flexGrow: 1, justifyContent: 'center' }}>
          {tabs.map(title => {
            const on = title === shown;
            return <Pressable key={title} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => open(title)}
              style={{ height: 46, minWidth: 48, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 3, borderColor: on ? color.primary : 'transparent' }}>
              <Text style={{ fontSize: 15, fontWeight: on ? '800' : '600', color: on ? color.primaryInk : color.muted }}>{title}</Text>
            </Pressable>;
          })}
        </ScrollView>
      </View>

      <ScrollView ref={list} style={{ flex: 1 }} contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, width: '100%', maxWidth: 600, alignSelf: 'center' }}>
        {shown === '캐릭터' && <>
          {travellers.length > 0 && <View style={{ gap: spacing.sm }}>
            {heading('누구와 여행할까요?')}
            <Segments name="외형" height={40} size={15} items={[['male', '남자'], ['female', '여자']]} value={worn.gender} onPick={gender => wear(worn.id, gender)} />
            <View style={grid}>{travellers.map(id => <Tile key={id} label={characters[id].name} say={`${characters[id].name}, ${characters[id].concept}`} width={tile}
              on={travel && worn.id === id} onPress={() => wear(id, worn.gender)}>
              <Image source={getAppearance(id, worn.gender).portrait} resizeMode="contain" style={{ width: tile - 16, height: 76 }} /></Tile>)}</View>
            <Text style={{ color: color.muted, ...type.caption }}>모습만 바뀌어요. 레벨, 경험치, 업적은 그대로예요.</Text>
          </View>}
          <View style={{ gap: spacing.sm }}>
            {heading('다른 캐릭터')}
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              {(['boy', 'girl', 'chibi'] as const).map(base => { const label = catalog.base.find(b => b.id === base)!.label; return <Tile key={base} label={base === 'chibi' ? '직접 꾸미기' : label} say={label}
                width={Math.floor((room - spacing.sm * 2) / 3)} on={look.base === base} onPress={() => { change({ ...look, base }); if (base === 'chibi') open('추천'); }}>
                {base === 'chibi' ? <ChibiFace look={{ ...full, base }} size={56} />
                  : <CharacterSprite who={base} action="idle" facing="front" scale={0.44} shadow={false} />}
              </Tile>; })}
            </View>
          </View>
        </>}
        {shown === '추천' && <>
          {ready.length > 0 && <View style={{ gap: spacing.sm }}>
            {heading('바로 고르기')}
            <View style={grid}>{ready.map(p => <Tile key={p.label} role="button" label={p.label} say={p.label + ' 고르기'} width={tile}
              on={chibi && JSON.stringify(complete(p.look)) === JSON.stringify(full)} onPress={() => change({ ...look, ...complete(p.look), accent: look.accent })}><ChibiFace look={p.look} size={60} /></Tile>)}</View>
          </View>}
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Pressable accessibilityRole="button" onPress={() => change({ ...savable(randomLook(look, Math.random, true), known), accent: look.accent })}
              style={{ flex: 1, height: 48, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: color.primarySoft }}>
              <Text style={{ fontWeight: '800', color: color.primaryInk }}>새 친구 뽑기</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={() => change({ ...look, ...complete(null), accent: look.accent })}
              style={{ flex: 1, height: 48, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: color.lineStrong }}>
              <Text style={{ fontWeight: '700', color: color.text }}>처음 모습으로</Text></Pressable>
          </View>
        </>}
        {group?.slots.map(({ slot, label }) => <View key={slot} style={{ gap: spacing.sm }}>
          {heading(label)}
          <View style={catalog[slot][0]?.value ? { ...grid, gap: 4 } : grid}>
            {offered(slot).map(p => {
              const on = full[slot as keyof typeof full] === p.id;
              return catalog[slot][0]?.value ? <Swatch key={p.id} hex={valueOf(slot, p.id)!} label={label + ' ' + p.label} on={on} onPress={() => set(slot, p.id)} />
                : <Tile key={p.id} label={p.label} on={on} width={tile} onPress={() => set(slot, p.id)}><Thumb look={look} slot={slot} id={p.id} /></Tile>;
            })}
          </View>
        </View>)}
        {shown === '이름표' && <View style={{ gap: spacing.sm }}>
          {heading('이름표 색')}
          <View style={{ ...grid, gap: 4 }}>
            {accents.map(a => <Swatch key={a} hex={a} label={'이름표 ' + a} on={(look.accent ?? accents[0]) === a} onPress={() => change({ ...look, accent: a })} />)}
          </View>
          <Text style={{ color: color.muted, ...type.caption }}>지도에서 내 이름 옆에 보이는 색이에요.</Text>
        </View>}
      </ScrollView>
    </View>
  );
}
