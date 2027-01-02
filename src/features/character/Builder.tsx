import { feel } from '@/lib/haptics';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Image, Pressable, ScrollView, View, useWindowDimensions, type ScrollViewInstance } from 'react-native';
import { Text } from '@/components/Text';
import { Icon } from '@/components/Icon';
import { CharacterSprite } from '@/features/world/CharacterSprite';
import type { Action, Facing } from '@/features/world/character-anim';
import { color, radius, spacing, type } from '@/theme/tokens';
import { accents, catalog, type Slot } from './catalog';
import type { Known, Look } from './look';
import { characters } from './travel/assets';
import { appearanceOf, characterIds, getAppearance } from './travel/appearance';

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
    {items.map(([id, label]) => <Pressable key={id} accessibilityRole="radio" accessibilityLabel={label} aria-checked={value === id} onPress={() => onPick(id)} hitSlop={{ top: 6, bottom: 6 }}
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
  return <Pressable accessibilityRole="radio" accessibilityLabel={label} aria-checked={on} onPress={onPress}
    style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 2, borderColor: on ? color.primary : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
    <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: hex, borderWidth: 1, borderColor: 'rgba(30,35,64,0.12)', alignItems: 'center', justifyContent: 'center' }}>
      {on && <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: color.surface, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="check" size={12} color={color.primaryInk} active /></View>}
    </View>
  </Pressable>;
}

/** One choice as a picture with its name. */
function Tile({ label, say = label, on, width, onPress, children }: { label: string; say?: string; on: boolean; width: number; onPress: () => void; children: ReactNode }) {
  return <Pressable accessibilityRole="radio" accessibilityLabel={say} aria-checked={on} onPress={onPress}
    style={({ pressed }) => ({ width, alignItems: 'center', gap: 4, paddingTop: 8, paddingBottom: 8, borderRadius: radius.md, borderWidth: 2,
      borderColor: on ? color.primary : color.line, backgroundColor: on ? color.primarySoft : color.surface, opacity: pressed ? 0.7 : 1 })}>
    {children}
    <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '700', color: on ? color.primaryInk : color.text, paddingHorizontal: 2 }}>{label}</Text>
  </Pressable>;
}

/**
 * Character picker. The character stays on its stage while the choices below it scroll, so every tap is seen at once.
 * Fills the room it is given; whoever shows it keeps the save button. Gender is never used here: any look suits anyone.
 */
export function Builder({ look, onChange, name, cheer, known = null, met = false, onMeet }: { look: Look; onChange: (look: Look) => void; name?: string; cheer?: boolean;
  /** What the server can save; anything else is not offered. */ known?: Known;
  /** 찬 and 찌스 can be worn; until then only their shapes show. */ met?: boolean; /** Watch the meeting again. */ onMeet?: () => void }) {
  const window = useWindowDimensions();
  const [tab, setTab] = useState('캐릭터');
  const [history, setHistory] = useState<Look[]>([]);
  const [turn, setTurn] = useState<Facing>('front');
  const [move, setMove] = useState<Action>('idle');
  const [again, setAgain] = useState(0);
  const [poke, react] = usePoke();
  const list = useRef<ScrollViewInstance>(null);
  const couple = met || look.base === 'boy' || look.base === 'girl';
  const travel = look.base === 'travel', worn = appearanceOf(look);
  // Every change remembers the look before it, so a regretted tap is one undo away.
  const change = (next: Look) => { tick(); setHistory(h => [...h.slice(-19), look]); onChange(next); };
  const offered = (slot: Slot) => known ? catalog[slot].filter(p => known[slot]?.includes(p.id)) : catalog[slot];
  const travellers = offered('base').some(b => b.id === 'travel') ? offered('characterId').map(c => characterIds.find(id => id === c.id)!) : [];
  const tabs = ['캐릭터', '이름표'];
  // Only the picture changes.
  const wear = (id: typeof worn.id, gender: typeof worn.gender) => change({ ...look, base: 'travel', characterId: id, appearanceGender: gender });
  const surprise = () => {
    const others = travellers.filter(id => !travel || id !== worn.id);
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
        <View style={{ position: 'absolute', right: 6, top: 8 }}><Control icon="shuffle" label="랜덤" off={!travellers.length} onPress={surprise} /></View>
      </View>
      <View style={{ flexDirection: 'row', gap: 6, paddingHorizontal: spacing.sm, paddingTop: spacing.sm, width: '100%', maxWidth: 600, alignSelf: 'center' }}>
        <Segments name="방향" items={turns} value={turn} onPick={to => { tick(); setTurn(to); }} />
        {/* A jump or cheer plays once; tapping it again plays it again. */}
        <Segments name="동작" items={moves} value={move} onPick={to => { tick(); setMove(to); if (to === move) setAgain(again + 1); }} />
      </View>

      <View style={{ borderBottomWidth: 1, borderColor: color.line, backgroundColor: color.bg }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" contentContainerStyle={{ paddingHorizontal: spacing.sm, flexGrow: 1, justifyContent: 'center' }}>
          {tabs.map(title => {
            const on = title === tab;
            return <Pressable key={title} accessibilityRole="tab" aria-selected={on} onPress={() => open(title)}
              style={{ height: 46, minWidth: 48, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 3, borderColor: on ? color.primary : 'transparent' }}>
              <Text style={{ fontSize: 15, fontWeight: on ? '800' : '600', color: on ? color.primaryInk : color.muted }}>{title}</Text>
            </Pressable>;
          })}
        </ScrollView>
      </View>

      <ScrollView ref={list} style={{ flex: 1 }} contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, width: '100%', maxWidth: 600, alignSelf: 'center' }}>
        {tab === '캐릭터' && <>
          {travellers.length > 0 && <View style={{ gap: spacing.sm }}>
            {heading('누구와 여행할까요?')}
            <Segments name="외형" height={40} size={15} items={[['male', '남자'], ['female', '여자']]} value={worn.gender} onPick={gender => wear(worn.id, gender)} />
            <View style={grid}>{travellers.map(id => <Tile key={id} label={characters[id].name} say={`${characters[id].name}, ${characters[id].concept}`} width={tile}
              on={travel && worn.id === id} onPress={() => wear(id, worn.gender)}>
              <Image source={getAppearance(id, worn.gender).portrait} resizeMode="contain" style={{ width: tile - 16, height: 76 }} /></Tile>)}</View>
            <Text style={{ color: color.muted, ...type.caption }}>모습만 바뀌어요. 레벨, 경험치, 업적은 그대로예요.</Text>
          </View>}
          <View style={{ gap: spacing.sm }}>
            {heading(couple ? '길에서 만난 두 사람' : '숨은 여행자')}
            {couple ? <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              {(['boy', 'girl'] as const).map(base => <Tile key={base} label={catalog.base.find(b => b.id === base)!.label}
                width={Math.floor((room - spacing.sm) / 2)} on={look.base === base} onPress={() => change({ ...look, base })}>
                <CharacterSprite who={base} action="idle" facing="front" scale={0.5} shadow={false} />
              </Tile>)}
            </View> : <View testID="hidden-couple" accessible accessibilityLabel="숨은 여행자 두 명. 둘이서 걷다 보면 만날지도 몰라요."
              style={{ borderRadius: radius.md, backgroundColor: color.sunken, alignItems: 'center', paddingVertical: spacing.md, gap: spacing.xs }}>
              <View style={{ flexDirection: 'row' }}>{(['boy', 'girl'] as const).map(who => <View key={who} style={{ alignItems: 'center' }}>
                <CharacterSprite who={who} action="idle" facing="front" scale={0.6} shadow={false} shade="#A9B5AF" />
                <Text style={{ color: color.muted, ...type.label, fontWeight: '800' }}>???</Text>
              </View>)}</View>
              <Text style={{ color: color.muted, ...type.caption }}>둘이서 걷다 보면 만날지도 몰라요.</Text>
            </View>}
            {couple && <Text style={{ color: color.muted, ...type.caption }}>이 여행을 처음 시작한 두 사람이에요.</Text>}
            {couple && onMeet && <Pressable accessibilityRole="button" accessibilityLabel="처음 만난 순간 다시 보기" onPress={onMeet} style={{ minHeight: 44, justifyContent: 'center' }}>
              <Text style={{ color: color.primaryInk, ...type.label }}>처음 만난 순간 다시 보기</Text></Pressable>}
          </View>
        </>}
        {tab === '이름표' && <View style={{ gap: spacing.sm }}>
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
