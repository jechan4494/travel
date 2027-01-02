import * as Clipboard from 'expo-clipboard';
import { useState, type ReactNode } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { Icon } from '@/components/Icon';
import { Text } from '@/components/Text';
import { Btn, Chip, Row } from '@/features/world/ui';
import { color, radius, spacing, type } from '@/theme/tokens';
import { factsOf, factWords } from './describe';
import { hoursIn, openNow } from './hours';
import { languages, langs } from './lang';
import { localAddress } from './osm';
import { setPlaceLang, useLangStore } from './store';
import type { PlaceView } from './usePlace';
import { hourWords } from './words';

/** Beside the name: which language this place is shown in. */
export function LangButton({ view }: { view: PlaceView }) {
  const open = useLangStore(s => s.open === view.ref);
  if (!view.enabled) return null;
  return <Pressable accessibilityRole="button" accessibilityLabel={`장소 정보 언어: ${languages[view.lang].label}`} accessibilityState={{ expanded: open }} hitSlop={6}
    onPress={() => useLangStore.setState({ open: open ? null : view.ref })} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 36,
      paddingHorizontal: 11, borderRadius: 18, backgroundColor: pressed || open ? color.primarySoft : color.surface, borderWidth: 1, borderColor: open ? color.primary : color.lineStrong })}>
    <Icon name="globe" size={16} color={color.primaryInk} />
    <Text style={{ color: color.text, fontSize: 13, fontWeight: '700' }}>{languages[view.lang].label}</Text>
  </Pressable>;
}

function Copy({ text, what }: { text: string; what: string }) {
  const [done, setDone] = useState(false);
  return <Pressable accessibilityRole="button" accessibilityLabel={`${what} 복사`} hitSlop={10} onPress={() => void Clipboard.setStringAsync(text).then(() => {
    setDone(true); setTimeout(() => setDone(false), 1600); }).catch(() => {})} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 28 }}>
    <Icon name={done ? 'check' : 'copy'} size={14} color={color.primaryInk} />
    <Text style={{ color: color.primaryInk, ...type.caption, fontWeight: '700' }}>{done ? '복사했어요' : '복사'}</Text>
  </Pressable>;
}

/** Under the name: the language list, the name in the chosen language when the title is something else, and always the name on the sign. */
export function PlaceNames({ view, title }: { view: PlaceView; title: string }) {
  const open = useLangStore(s => s.open === view.ref), { names } = view;
  if (!view.enabled) return null;
  const local = names.original ?? (title !== names.shown ? names.shown : null);
  return <View style={{ gap: 4 }}>
    {open && <View accessibilityRole="radiogroup" accessibilityLabel="장소 정보 언어 고르기" style={{ gap: spacing.sm, paddingBottom: spacing.sm }}>
      <Row>{langs.map(l => <Chip key={l} label={languages[l].label} active={l === view.lang} onPress={() => setPlaceLang(view.ref, l)} />)}</Row>
      <Text style={{ color: color.muted, ...type.caption }}>이 장소만 바뀌어요. 늘 쓰는 언어는 마이 › 설정에서 정해요.</Text>
    </View>}
    {title !== names.shown && !!names.original && <Text style={{ color: color.text, ...type.body, fontWeight: '700' }}>{names.shown}</Text>}
    {(!!local || !!names.english) && <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: spacing.sm }}>
      {!!local && <><Text style={{ flexShrink: 1, color: color.muted, ...type.label }}>{local}</Text><Copy text={local} what="현지 이름" /></>}
      {!!names.english && <Text style={{ flexShrink: 1, color: color.muted, ...type.caption }}>{local ? '· ' : ''}{names.english}</Text>}
    </View>}
  </View>;
}

const Bars = ({ widths }: { widths: `${number}%`[] }) => <View accessibilityLabel="장소 정보를 불러오는 중" style={{ gap: 8 }}>
  {widths.map((w, i) => <View key={i} style={{ width: w, height: 13, borderRadius: 7, backgroundColor: color.line }} />)}</View>;
const Line = ({ icon, children }: { icon: string; children: ReactNode }) => <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
  <Icon name={icon} size={16} color={color.muted} /><View style={{ flex: 1, gap: 2 }}>{children}</View></View>;
const Small = ({ children }: { children: ReactNode }) => <Text style={{ color: color.muted, ...type.label }}>{children}</Text>;

/** The address people there can read, asked for only when someone wants it. */
function LocalAddress({ view }: { view: PlaceView }) {
  const [state, setState] = useState<{ ref: string; text: string } | 'busy' | 'failed' | null>(null);
  if (!/^osm:/.test(view.ref)) return null;
  if (state && typeof state === 'object') return <Row><Text style={{ flexShrink: 1, color: color.muted, ...type.caption }}>{state.text || '현지 주소가 없어요'}</Text>
    {!!state.text && <Copy text={state.text} what="현지 주소" />}</Row>;
  return <Pressable accessibilityRole="button" disabled={state === 'busy'} hitSlop={8} onPress={() => { setState('busy');
    localAddress(view.ref).then(text => setState({ ref: view.ref, text })).catch(() => setState('failed')); }}>
    <Text style={{ color: color.primaryInk, ...type.caption, fontWeight: '700' }}>{state === 'busy' ? '찾는 중…' : state === 'failed' ? '다시 시도' : '현지어 주소 보기'}</Text></Pressable>;
}

/** "어떤 곳인가요?": what it is, when it is open, where; nothing that the sources do not say. */
export function About({ view, timeZone, lng }: { view: PlaceView; timeZone?: string; lng: number | null }) {
  const [more, setMore] = useState(false), [original, setOriginal] = useState(false);
  const { lang, tags, intro, writing } = view;
  const card = { gap: spacing.sm, backgroundColor: color.surface, borderRadius: radius.lg, padding: spacing.md };
  if (!view.enabled) return null;
  const heading = <Text accessibilityRole="header" style={{ color: color.text, ...type.heading }}>어떤 곳인가요?</Text>;
  if (view.loading) return <View style={card}>{heading}<Bars widths={['92%', '78%', '45%']} /></View>;
  if (view.failed) return <View style={card}>{heading}<Small>장소 정보를 불러오지 못했어요. 저장과 일정 추가는 그대로 할 수 있어요.</Small>
    <Row><Btn small tone="plain" label="다시 시도" onPress={view.retry} /></Row></View>;
  // Nothing on the map matches: say nothing rather than guess.
  if (!view.known) return null;
  const hours = hoursIn(tags.opening_hours, lang);
  // The trip's clock is only right for places near the trip.
  const near = !!timeZone && lng != null && Math.abs(offset(timeZone) - lng / 15) < 3.5;
  const open = near ? openNow(tags.opening_hours, timeZone!) : null;
  const extra = factWords(factsOf(tags), lang).join(' · ');
  const phone = tags.phone ?? tags['contact:phone'], site = tags.website ?? tags['contact:website'];
  const text = intro?.how === 'facts' || !intro ? view.plain : intro.text;
  const label = { article: '', facts: '', original: '', translated: '자동 번역', ai: 'AI 요약' }[intro?.how ?? 'facts'];
  return <View style={card}>
    <Row style={{ justifyContent: 'space-between' }}>{heading}
      {!writing && !!label && <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: color.primarySoft }}>
        <Text style={{ color: color.primaryInk, fontSize: 12, fontWeight: '700' }}>{label}</Text></View>}</Row>
    {writing ? <Bars widths={['95%', '88%', '60%']} /> : <>
      {!!view.tagline && <Text style={{ color: color.text, ...type.body, fontWeight: '700' }}>{view.tagline}</Text>}
      <Text style={{ color: color.text, ...type.body, lineHeight: 22 }}>{text}{more && intro?.more ? ' ' + intro.more : ''}</Text>
      {intro?.how === 'original' && <Row><Text style={{ flexShrink: 1, color: color.muted, ...type.caption }}>지금은 번역하지 못해 원문을 보여드려요.</Text>
        <Btn small tone="plain" label="번역 다시 시도" onPress={view.retry} /></Row>}
      {original && !!intro?.original && <Text style={{ color: color.muted, ...type.label, lineHeight: 20 }}>{intro.original}</Text>}
      <Row>
        {!!intro?.more && <Chip label={more ? '접기' : '더보기'} onPress={() => setMore(!more)} />}
        {(intro?.how === 'translated' || intro?.how === 'ai') && !!intro.original && <Chip label={original ? '원문 숨기기' : '원문 보기'} onPress={() => setOriginal(!original)} />}
      </Row>
    </>}
    {!!view.kind && <Line icon="flag"><Small>{view.kind}</Small></Line>}
    {!!hours && <Line icon="clock">{open != null && <Text style={{ color: open ? color.primaryInk : color.secondaryInk, ...type.label, fontWeight: '800' }}>
      {hourWords[open ? 'open' : 'closed']![lang]}</Text>}<Small>{hours}</Small></Line>}
    <Line icon="pin">{view.address == null ? <Bars widths={['70%']} /> : <Small>{view.address || '주소 정보가 아직 없어요'}</Small>}<LocalAddress key={view.ref} view={view} /></Line>
    {!!phone && <Line icon="phone"><Small>{phone}</Small></Line>}
    {!!extra && <Line icon="check"><Small>{extra}</Small></Line>}
    <Row>
      {!!site && /^https?:\/\//.test(site) && <Btn small tone="plain" icon="external" label="웹사이트" onPress={() => void Linking.openURL(site)} />}
      {!!intro?.article && <Btn small tone="plain" icon="external" label="위키백과에서 더 보기" onPress={() => void Linking.openURL(intro.article!.url)} />}
    </Row>
    <Text style={{ color: color.muted, ...type.caption }}>{['출처: ' + (intro?.article ? `위키백과(${intro.article.lang}) CC BY-SA · ` : '') + 'OpenStreetMap 기여자',
      intro?.how === 'translated' && 'MyMemory 자동 번역이라 틀릴 수 있어요', intro?.how === 'ai' && '위 출처의 내용만 AI가 정리했어요'].filter(Boolean).join(' · ')}</Text>
  </View>;
}
/** Hours ahead of UTC right now. */
function offset(timeZone: string) {
  try { const at = new Date(); return (Date.parse(at.toLocaleString('en-US', { timeZone })) - Date.parse(at.toLocaleString('en-US', { timeZone: 'UTC' }))) / 3_600_000; } catch { return NaN; }
}
