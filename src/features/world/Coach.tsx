// The tutorial on screen: a character's speech bubble, a spotlight on the one control to press next, and an arrow. Only
// the bubble itself takes touches: the dimming lets every press through, so nothing in the app is ever locked. What to say
// and point at comes from features/tutorial; this file only draws it.
import { useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, Pressable, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { Text } from '@/components/Text';
import { useCalm } from '@/lib/calm';
import { Icon } from '@/components/Icon';
import { END, backward, canGoBack, forward, progress, sceneOf, type Guide, type Run } from '@/features/tutorial/engine';
import type { Facts } from '@/features/tutorial/guides';
import { measure, sheetScroll } from '@/features/tutorial/anchors';
import { ARROW, bubbleAt, holeOf, maskPath, placeOf, type Box } from '@/features/tutorial/layout';
import { color, radius, shadow, spacing, type } from '@/theme/tokens';
import { avatarOf } from './characters';
import { CharacterSprite } from './CharacterSprite';
import type { Action } from './character-anim';
import { useGame } from './game';
import { GuidePopup } from './GuidePopup';
import { Btn } from './ui';

type Props = { guide: Guide<Facts>; run: Run; facts: Facts;
  /** Space taken by the phone's own bars. */
  top: number; bottom: number; tabBar: number;
  offline: boolean;
  /** When a request last failed (ms), 0 if it did not. */
  failedAt: number;
  onRun: (run: Run) => void; onPractised: () => void; onClose: (status: 'paused' | 'done') => void };

export function Coach(props: Props) {
  const { guide, run, facts } = props;
  const typing = useTyping();
  if (run.step === END) return <GuidePopup mood="celebrate" bottom={props.bottom} title={guide.end.title} body={guide.end.say}
    onClose={() => props.onClose('done')} actions={[{ label: '좋아, 출발!', icon: 'map', run: () => props.onClose('done') }]} />;
  const now = sceneOf(guide, run, facts);
  // While the keyboard is up there is no room to spare, and the person is busy with what was asked.
  if (!now || typing) return null;
  // Keyed: every step, and every new thing to point at, measures and appears afresh.
  if (run.step === 'finish') return <Practice key="finish" {...props} say={now.scene.say} ready={now.ready} />;
  return <Pointing key={run.step + run.page + (now.scene.target ?? '')} {...props} now={now} />;
}

const same = (a: Box | null, b: Box | null) => a === b || (!!a && !!b && Math.abs(a.x - b.x) < 2 && Math.abs(a.y - b.y) < 2
  && Math.abs(a.width - b.width) < 2 && Math.abs(a.height - b.height) < 2);

/** Follows a control while it is on screen. Null until it has stood still for a moment (sheets slide in). */
function useTarget(name: string | undefined, other: string | undefined, reveal: boolean | undefined) {
  const [found, setFound] = useState<{ box: Box | null; frame: Box | null; at: ReturnType<typeof placeOf> } | null>(null);
  useEffect(() => {
    if (!name) return;
    let live = true, busy = false, tries = 0, settled = 0;
    let last: Box | null = null;
    const look = async () => {
      if (busy) return;
      busy = true;
      const [box, root, sheet] = await Promise.all([measure(name).then(b => b ?? (other ? measure(other) : null)), measure('world'), name.startsWith('sheet:') ? measure('sheet') : null]);
      busy = false;
      if (!live || !root) return;
      const local = (b: Box | null) => b && { ...b, x: b.x - root.x, y: b.y - root.y };
      const now = local(box), frame = name.startsWith('sheet:') ? local(sheet) : { ...root, x: 0, y: 0 };
      settled = same(last, now) ? settled + 1 : 0;
      last = now;
      if (!settled) { setFound(f => f && f.at !== 'gone' ? null : f); return; }
      const at = frame ? placeOf(now, frame) : 'gone';
      setFound(f => f && f.at === at && same(f.box, now) && same(f.frame, frame) ? f : { box: now, frame, at });
      // Something to look at further down the sheet: bring it up, a few times at most (content may still be loading).
      if (reveal && now && frame && (at === 'below' || at === 'above') && tries < 4) { tries++; settled = 0; sheetScroll.by?.(now.y - frame.y - 16); }
    };
    void look();
    const timer = setInterval(() => void look(), 180);
    return () => { live = false; clearInterval(timer); };
  }, [name, other, reveal]);
  return found;
}

/** The on-screen keyboard is up (phones), or a field has the focus on a phone-sized browser window. */
export function useTyping() {
  const [up, setUp] = useState(false);
  useEffect(() => {
    if (Platform.OS !== 'web') {
      const subs = [Keyboard.addListener('keyboardDidShow', () => setUp(true)), Keyboard.addListener('keyboardDidHide', () => setUp(false))];
      return () => subs.forEach(s => s.remove());
    }
    // Back only after a pause: a press that leaves the field must not find the bubble under the finger.
    let left = 0;
    const check = () => {
      const now = window.innerWidth < 640 && ['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName ?? '');
      left = now ? 0 : left + 1;
      if (now) setUp(true); else if (left > 1) setUp(false);
    };
    // A field taken off the page while focused fires no event of its own.
    const timer = setInterval(check, 400);
    window.addEventListener('focusin', check);
    return () => { clearInterval(timer); window.removeEventListener('focusin', check); };
  }, []);
  return up;
}

function Pointing({ now, ...props }: Props & { now: NonNullable<ReturnType<typeof sceneOf<Facts>>> }) {
  const { width, height } = useWindowDimensions();
  const { scene } = now;
  const target = useTarget(scene.target, scene.other, scene.reveal);
  const [tall, setTall] = useState(150);
  const hole = target?.at === 'here' && target.box && target.frame ? holeOf(target.box, target.frame) : null;
  // Without a target the bubble rests below the trip button; over a full-height sheet that would cover its title, so lower.
  // Search results list below the search field, which stays in use: rest under it.
  const area = { width, height, top: props.top + (props.facts.panel === 'search' && !props.facts.picking ? 124 : 68), bottom: height - props.tabBar - 8 };
  const spot = bubbleAt(hole, tall, hole ? { ...area, top: props.top + 8 } : area,
    // The sheet's title and handle sit above its scrolling part.
    scene.target?.startsWith('sheet:') && target?.frame ? target.frame.y - 80 : undefined);
  const away = target?.at === 'below' ? ' (조금 아래로 내리면 있어 ↓)' : target?.at === 'above' ? ' (조금 위로 올리면 있어 ↑)' : '';
  const say = target?.at === 'gone' && scene.missing ? scene.missing : scene.say + away;
  return <View pointerEvents="box-none" testID="coach" style={{ position: 'absolute', inset: 0 }}>
    {hole && <Animated.View key="hole" entering={FadeIn.duration(200)} pointerEvents="none" style={{ position: 'absolute', inset: 0 }}>
      {!scene.light && <Svg width={width} height={height} style={{ position: 'absolute' }}>
        <Path d={maskPath(width, height, hole, 18)} fill="rgba(23,32,28,0.5)" fillRule="evenodd" /></Svg>}
      <View testID="coach-hole" style={{ position: 'absolute', left: hole.x, top: hole.y, width: hole.width, height: hole.height, borderRadius: 18,
        borderWidth: 3, borderColor: color.accent }} />
      {spot.side && <Pointer x={Math.max(26, Math.min(width - 26, hole.x + hole.width / 2))}
        y={spot.side === 'below' ? hole.y + hole.height + 3 : hole.y - ARROW + 3} up={spot.side === 'below'} />}
    </Animated.View>}
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 12, right: 12, top: spot.top, alignItems: 'center' }}>
      <Bubble {...props} title={now.step.title} say={say} ready={now.ready} alone={now.step.alone} onTall={setTall} />
    </View>
  </View>;
}

/** A small arrow nudging towards the control. */
function Pointer({ x, y, up }: { x: number; y: number; up: boolean }) {
  const reduced = useCalm();
  const t = useSharedValue(0);
  useEffect(() => { if (!reduced) t.set(withRepeat(withTiming(1, { duration: 520 }), -1, true)); }, [t, reduced]);
  const nudge = useAnimatedStyle(() => ({ transform: [{ translateY: (up ? 5 : -5) * t.get() }] }));
  return <Animated.View style={[{ position: 'absolute', left: x - 12, top: y, width: 24, height: 24 }, nudge]}>
    <Svg width={24} height={24} viewBox="0 0 24 24">
      <Path d={up ? 'M12 2 21 13H15.5V22H8.5V13H3Z' : 'M12 22 3 11H8.5V2H15.5V11H21Z'} fill={color.accent} stroke="#FFFFFF" strokeWidth={2} strokeLinejoin="round" />
    </Svg>
  </Animated.View>;
}

function Bubble({ guide, run, facts, title, say, ready, alone, offline, failedAt, mood = 'idle', onRun, onClose, onTall }: Props & {
  title: string; say: string; ready: boolean; alone?: string; mood?: Action; onTall?: (height: number) => void }) {
  const game = useGame();
  const [since] = useState(() => Date.now());
  const look = avatarOf(game.ready?.data.members.find(m => m.user_id === game.me));
  const at = progress(guide, run, facts);
  const trouble = offline ? '지금은 연결이 끊겼어. 연결되면 이어서 하거나 건너뛰어도 괜찮아.'
    : failedAt > since ? '이번엔 잘 안 됐어. 한 번 더 눌러 보거나 건너뛰어도 괜찮아.' : '';
  return <View testID="coach-bubble" onLayout={e => onTall?.(Math.ceil(e.nativeEvent.layout.height))} style={{ width: '100%', maxWidth: 460,
    backgroundColor: color.bg, borderRadius: radius.xl, paddingVertical: 10, paddingLeft: 8, paddingRight: 12, gap: 4, ...shadow.sheet }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <CharacterSprite who={look.model} look={look.look} action={mood} facing="front" scale={0.6} />
      <View style={{ flex: 1, gap: 2 }} accessibilityLiveRegion="polite">
        <Text style={{ color: color.primaryInk, ...type.eyebrow, paddingRight: 32 }}>
          {at.total > 1 ? `${at.at}/${at.total} · ` : ''}{title}</Text>
        <Text style={{ color: color.text, ...type.body, fontWeight: '700' }}>{say}</Text>
        {!!trouble && <Text accessibilityRole="alert" style={{ color: color.secondaryInk, ...type.caption }}>{trouble}</Text>}
      </View>
    </View>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 4 }}>
      {canGoBack(guide, run, facts) && <><Quiet label="이전" onPress={() => onRun(backward(guide, run, facts))} /><View style={{ flex: 1 }} /></>}
      {alone && <Quiet label={alone} onPress={() => onRun(forward(guide, { ...run, solo: true }, { ...facts, solo: true }, true))} />}
      {!ready && <Quiet label="건너뛰기" onPress={() => onRun(forward(guide, run, facts, true))} />}
      {ready && <Btn small label="다음" icon="chevron" onPress={() => onRun(forward(guide, run, facts))} />}
    </View>
    <Pressable accessibilityRole="button" testID="앱 사용법 그만 보기" accessibilityLabel="앱 사용법 그만 보기" onPress={() => onClose('paused')} hitSlop={4}
      style={{ position: 'absolute', right: 4, top: 2, width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name="close" size={16} color={color.muted} /></Pressable>
  </View>;
}

function Quiet({ label, onPress }: { label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={{ top: 4, bottom: 4 }}
    style={({ pressed }) => ({ minHeight: 38, justifyContent: 'center', paddingHorizontal: 10, borderRadius: radius.sm,
      backgroundColor: pressed ? color.sunken : 'transparent' })}>
    <Text style={{ color: color.muted, ...type.label }}>{label}</Text></Pressable>;
}

const practice = [
  { label: '도착했어요', icon: 'pin', hint: '장소에 도착하면 이 버튼이 나타나. 눌러 봐!' },
  { label: '사진 남기기', icon: 'camera', hint: '이제 사진이나 한 줄 기록을 남겨 보자.' },
  { label: '퀘스트 완료', icon: 'check', hint: '다 했으면 완료! 진짜 퀘스트라면 경험치도 받아.' },
] as const;

/** A pretend quest to finish. It exists only in this component: nothing is sent, saved or rewarded, real quests stay as they are. */
function Practice({ say, ready, ...props }: Props & { say: string; ready: boolean }) {
  const [step, setStep] = useState(0);
  const reduced = useCalm();
  const last = useRef(props.onPractised);
  useEffect(() => { last.current = props.onPractised; });
  useEffect(() => { if (step === practice.length) last.current(); }, [step]);
  const now = practice[step];
  return <View testID="coach" style={{ position: 'absolute', inset: 0, justifyContent: 'flex-end', alignItems: 'center', gap: spacing.md,
    padding: 12, paddingBottom: props.bottom + 12, backgroundColor: 'rgba(23,32,28,0.5)' }}>
    <Animated.View entering={reduced ? FadeIn : FadeInDown.duration(240)} exiting={FadeOut.duration(120)} testID="coach-practice" style={{ width: '100%', maxWidth: 460,
      backgroundColor: color.surface, borderRadius: radius.xl, borderWidth: 2, borderStyle: 'dashed', borderColor: color.accent, padding: spacing.lg, gap: spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ backgroundColor: color.accentSoft, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 }}>
          <Text style={{ color: color.accentInk, fontSize: 12, fontWeight: '800' }}>연습</Text></View>
        <Text style={{ flex: 1, color: color.text, ...type.heading }}>전망대에서 사진 찍기</Text>
      </View>
      {practice.map((p, i) => <View key={p.label} accessibilityLabel={`${p.label} ${i < step ? '완료' : '아직'}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: i < step ? color.primary : color.sunken }}>
          <Icon name={i < step ? 'check' : p.icon} size={15} color={i < step ? color.onPrimary : color.muted} active /></View>
        <Text style={{ color: i === step ? color.text : color.muted, ...type.label }}>{p.label}</Text>
      </View>)}
      {now ? <><Text style={{ color: color.muted, ...type.caption }}>{now.hint}</Text>
        <View style={{ flexDirection: 'row' }}><Btn grow icon={now.icon} label={now.label} onPress={() => setStep(step + 1)} /></View></>
        : <Text style={{ color: color.muted, ...type.caption }}>연습이라 저장되지 않았고 경험치도 없어. 진짜 퀘스트는 그대로 있어.</Text>}
    </Animated.View>
    <Bubble {...props} title="퀘스트 완료" say={say} ready={ready} mood={now ? 'idle' : 'celebrate'} />
  </View>;
}
