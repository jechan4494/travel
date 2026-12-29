// The card an event arrives in: a small icon drops in, opens into a card with a little recoil, and folds back into the icon
// when its time is over. It can be flicked away, and a tap goes where it happened. Everything moves on the UI thread.
import { useCallback, useEffect, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { Easing, Extrapolation, FadeOut, cancelAnimation, interpolate, runOnJS, useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { Icon } from '@/components/Icon';
import { Text } from '@/components/Text';
import { useCalm } from '@/lib/calm';
import { useEffects } from '@/stores/effects';
import { color, radius, shadow, spacing, type } from '@/theme/tokens';
import { Burst } from '../world/Burst';
import { Press } from '../world/ui';
import { specs, type Spec, type TripEvent } from './kinds';

const tones: Record<Spec['tone'], { bg: string; fg: string; ring: string }> = {
  green: { bg: color.primary, fg: '#FFFFFF', ring: color.primarySoft }, orange: { bg: color.secondary, fg: '#FFFFFF', ring: color.secondarySoft },
  butter: { bg: color.accent, fg: color.accentInk, ring: color.accentSoft }, blue: { bg: color.gps, fg: '#FFFFFF', ring: '#E3EEF9' }, night: { bg: '#2E3A5C', fg: '#FFD978', ring: '#DDE3F2' },
};
const SEED = 56;

export function EventCard({ event, top, onClose, onGo, onAnswer }: { event: TripEvent; top: number; onClose: () => void; onGo?: () => void;
  onAnswer?: (yes: boolean) => void }) {
  const spec = specs[event.kind], tone = tones[spec.tone], pill = spec.tier === 'pill';
  const calm = useCalm(), sparkle = useEffects(s => s.sparkle) && !calm && !!spec.sparkle;
  const window = useWindowDimensions();
  const width = Math.min(window.width - 24, 460);
  const [height, setHeight] = useState(0);
  /** Dropped in (0–1), opened (0–1), recoil, and how far a finger moved it. */
  const drop = useSharedValue(0), open = useSharedValue(0), squash = useSharedValue(0), x = useSharedValue(0), y = useSharedValue(0), tall = useSharedValue(SEED);
  const leaving = useSharedValue(false);
  const [gone, setGone] = useState(false);
  useEffect(() => { if (gone) onClose(); }, [gone, onClose]);

  useEffect(() => {
    if (!height) return;
    tall.set(height);
    if (calm) { drop.set(withTiming(1, { duration: 160 })); open.set(1); return; }
    drop.set(withSpring(1, { mass: 1, damping: 18, stiffness: 240 }));
    open.set(withDelay(230, withSpring(1, { mass: 1, damping: 20, stiffness: 210 })));
    squash.set(withDelay(330, withSequence(withTiming(1, { duration: 90 }), withSpring(0, { mass: 1, damping: 9, stiffness: 260 }))));
  }, [height, calm, drop, open, squash, tall]);
  useEffect(() => () => { for (const v of [drop, open, squash, x, y]) cancelAnimation(v); }, [drop, open, squash, x, y]);

  const leave = useCallback(() => {
    if (leaving.get()) return;
    leaving.set(true);
    if (calm) { drop.set(withTiming(0, { duration: 140 }, () => runOnJS(setGone)(true))); return; }
    open.set(withTiming(0, { duration: 190, easing: Easing.inOut(Easing.quad) }));
    drop.set(withDelay(150, withTiming(0, { duration: 190, easing: Easing.in(Easing.quad) }, () => runOnJS(setGone)(true))));
  }, [calm, drop, open, leaving]);

  // Its time runs only while nobody holds it.
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (held || !height) return;
    const timer = setTimeout(leave, spec.show);
    return () => clearTimeout(timer);
  }, [held, height, leave, spec.show]);

  const [pan] = useState(() => Gesture.Pan().activeOffsetX([-8, 8]).activeOffsetY([-6, 14]).onStart(() => { runOnJS(setHeld)(true); })
    .onUpdate(e => {
      // Sideways or up it follows the finger; down it only gives a little.
      const side = Math.abs(e.translationX) > Math.abs(e.translationY);
      x.set(side ? e.translationX : 0);
      y.set(side ? 0 : e.translationY < 0 ? e.translationY : 14 * (1 - Math.exp(-e.translationY / 60)));
    })
    .onEnd(e => {
      const away = Math.abs(x.get()) > 90 || Math.abs(x.get()) > 20 && Math.abs(e.velocityX) > 600, up = y.get() < -28 || y.get() < -8 && e.velocityY < -500;
      if (away || up) {
        leaving.set(true);
        if (away) x.set(withTiming(Math.sign(x.get()) * 520, { duration: 180 }, () => runOnJS(setGone)(true)));
        else y.set(withTiming(-260, { duration: 180 }, () => runOnJS(setGone)(true)));
        return;
      }
      x.set(withSpring(0, { mass: 1, damping: 18, stiffness: 220 }));
      y.set(withSpring(0, { mass: 1, damping: 18, stiffness: 220 }));
      runOnJS(setHeld)(false);
    }));

  const place = useAnimatedStyle(() => ({ opacity: Math.min(1, drop.get() * 1.6) * interpolate(Math.abs(x.get()), [0, 260], [1, 0.2], Extrapolation.CLAMP),
    transform: [{ translateX: x.get() }, { translateY: y.get() + (calm ? 0 : (drop.get() - 1) * 90) }, { scale: calm ? 1 : 0.6 + 0.4 * drop.get() },
      { scaleX: 1 + squash.get() * 0.03 }, { scaleY: 1 - squash.get() * 0.06 }] }));
  const box = useAnimatedStyle(() => ({ width: SEED + (width - SEED) * Math.min(1, open.get()), height: Math.max(40, SEED + (tall.get() - SEED) * open.get()),
    borderRadius: interpolate(open.get(), [0, 1], [SEED / 2, 22], Extrapolation.CLAMP) }));
  const words = useAnimatedStyle(() => ({ opacity: interpolate(open.get(), [0.55, 1], [0, 1], Extrapolation.CLAMP) }));

  const detail = event.lines?.length ? event.lines : null;
  const label = [event.title, event.body, ...detail ?? []].filter(Boolean).join('. ');
  const act = (run?: () => void) => { run?.(); leave(); };
  return <View pointerEvents="box-none" style={{ position: 'absolute', top, left: 0, right: 0, alignItems: 'center', zIndex: 40 }}>
    <GestureDetector gesture={pan}>
      <Animated.View testID="event-card" exiting={FadeOut.duration(100)} style={[{ alignItems: 'center' }, place]}>
        {sparkle && !!height && <View pointerEvents="none" style={{ position: 'absolute', top: 14, alignItems: 'center' }}><Burst count={10} radius={110} size={22} only="sparkle" /></View>}
        <Animated.View style={[{ backgroundColor: color.surface, overflow: 'hidden', borderWidth: 1.5, borderColor: tone.ring, ...shadow.float }, box]}>
          <View onLayout={e => { const h = Math.ceil(e.nativeEvent.layout.height); if (h !== height) setHeight(h); }} style={{ position: 'absolute', top: 0, left: 0, width: width - 3 }}>
            <Pressable accessibilityRole={onGo ? 'button' : 'alert'} accessibilityLabel={label} accessibilityLiveRegion="polite" accessibilityHint={onGo ? '눌러서 바로 가기' : undefined}
              onPress={onGo ? () => act(onGo) : undefined} onPressIn={() => setHeld(true)} onPressOut={() => setHeld(false)}
              style={{ flexDirection: 'row', alignItems: detail || onAnswer ? 'flex-start' : 'center', gap: 12, padding: 8, paddingRight: 14, minHeight: SEED - 3 }}>
              <View style={{ width: 37, height: 37, borderRadius: 19, backgroundColor: tone.bg, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name={spec.icon} size={20} color={tone.fg} active />
              </View>
              <Animated.View style={[{ flex: 1, minWidth: 0, gap: 2, paddingVertical: 1 }, words]}>
                <Text numberOfLines={pill ? 1 : 2} style={{ color: color.text, ...type.label, fontWeight: '800' }}>{event.title}</Text>
                {!!event.body && <Text numberOfLines={pill ? 1 : 2} style={{ color: event.offer ? color.text : color.muted, ...(event.offer ? type.body : type.caption), fontWeight: event.offer ? '800' : '600' }}>{event.body}</Text>}
                {detail?.map((line, i) => <Text key={i} numberOfLines={3} style={{ color: color.muted, ...type.caption }}>{line}</Text>)}
              </Animated.View>
              {onGo && <Animated.View style={[{ alignSelf: 'center' }, words]}>{!pill && event.action
                ? <Text style={{ color: color.primaryInk, ...type.caption, fontWeight: '800' }}>{event.action}</Text> : <Icon name="chevron" size={18} color={color.muted} />}</Animated.View>}
            </Pressable>
            {onAnswer && <Animated.View style={[{ flexDirection: 'row', gap: spacing.sm, paddingHorizontal: 12, paddingBottom: 12 }, words]}>
              {([[true, '해볼래!'], [false, '다음에']] as const).map(([yes, text]) => <View key={text} style={{ flex: 1 }}><Press label={text} onPress={() => act(() => onAnswer(yes))}
                style={{ height: 44, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: yes ? color.primary : color.sunken }}>
                <Text style={{ color: yes ? color.onPrimary : color.text, ...type.label, fontWeight: '800' }}>{text}</Text></Press></View>)}
            </Animated.View>}
          </View>
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  </View>;
}
