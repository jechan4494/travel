import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Icon } from '@/components/Icon';
import { Screen, wholeWords } from '@/components/Screen';
import { Text } from '@/components/Text';
import { notify } from '@/lib/dialog';
import { Btn, Card, Empty, Failed, Loading, Meter, P, Pill, Section, Segments } from '@/features/world/ui';
import { color, radius, spacing, type } from '@/theme/tokens';
import { Atlas } from './Atlas';
import { Banner, CardArt, Emblem, Ring, Stamp } from './Badge';
import { useCollection, useTraveler, useWardrobe } from './api';
import { cards, icons, lookSlots, maps, pagesOf, passports, progressOf, slotNames, type Collection, type Item, type Slot } from './collection';

const tabs = [{ id: 'passport', label: '여권' }, { id: 'map', label: '지도' }, { id: 'titles', label: '칭호' }, { id: 'feats', label: '업적' }, { id: 'looks', label: '꾸미기' }] as const;
type Tab = (typeof tabs)[number]['id'];

/** Everything collected on the way: passport, exploration map, titles, feats, and the looks that levels bring. */
export default function CollectionScreen() {
  const { tab: opened } = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(tabs.find(t => t.id === opened)?.id ?? 'passport');
  const query = useCollection();
  const data = query.data;
  const { wear, saw } = useWardrobe();
  const [busy, setBusy] = useState(false);
  const looked = useRef(false), fresh = !!data?.items.some(i => i.fresh);
  useEffect(() => {
    if (!fresh || looked.current) return;
    looked.current = true;
    void saw().catch(() => {});
  }, [fresh, saw]);
  const put = async (slot: Slot, item: string | null) => {
    setBusy(true);
    try { await wear(slot, item); }
    catch { notify('바꾸지 못했어요', '연결을 확인하고 다시 시도해 주세요.'); }
    finally { setBusy(false); }
  };
  return <Screen modal title="나의 수집품">
    <Segments value={tab} onChange={setTab} options={[...tabs]} />
    {!data ? query.isError ? <Failed title="수집품을 불러오지 못했어요" busy={query.isFetching} onRetry={() => void query.refetch()} /> : <Loading />
      : tab === 'passport' ? <Passport data={data} /> : tab === 'map' ? <Atlas stamps={data.stamps} theme={data.style.map?.id} />
        : tab === 'looks' ? <Looks data={data} busy={busy} put={put} />
          : <Goals data={data} slot={tab === 'titles' ? 'title' : 'emblem'} busy={busy} put={put} />}
  </Screen>;
}

function Passport({ data }: { data: Collection }) {
  const t = useTraveler().data;
  const pages = pagesOf(data.stamps), c = passports[data.style.passport?.id ?? ''] ?? passports['']!;
  const cities = data.stamps.filter(s => s.kind === 'city').length;
  return <>
    <View style={{ gap: spacing.sm, padding: spacing.xl, borderRadius: radius.lg, backgroundColor: c.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Icon name="index" size={30} color={c.ink} active />
        <View style={{ flex: 1 }}><Text style={{ color: c.ink, ...type.eyebrow, letterSpacing: 2 }}>PASSPORT</Text>
          <Text style={{ color: c.ink, fontFamily: 'Jua', fontSize: 24, lineHeight: 32 }}>여행자 여권</Text></View>
      </View>
      <Text lineBreakStrategyIOS="hangul-word" style={[{ color: c.ink, ...type.body }, wholeWords]}>{[t && `Lv.${t.level} ${t.rank}`, `나라 ${pages.length}곳`, `도시 ${cities}곳`].filter(Boolean).join(' · ')}</Text>
    </View>
    {!pages.length && <Empty icon="stamp" title="아직 스탬프가 없어요" hint="원정을 마치면 다녀온 도시와 나라의 스탬프가 찍혀요." />}
    {pages.map(page => <Section key={page.code} title={page.country} right={<Text style={{ color: color.muted, ...type.label }}>{`도시 ${page.cities.length}곳`}</Text>}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {[...(page.stamp ? [page.stamp] : []), ...page.cities].map(s => <Stamp key={s.kind + s.name + s.at} stamp={s} gold={!!data.style.stamp} />)}</View>
    </Section>)}
    {pages.length > 0 && <P soft>실선은 GPS로 도착한 곳, 점선은 내가 남긴 기록이에요. 여권은 나에게만 보여요.</P>}
  </>;
}

type Put = (slot: Slot, item: string | null) => Promise<void>;

/** Titles and feats: what each asks for, how far I am, and which one to show on my card. */
function Goals({ data, slot, busy, put }: { data: Collection; slot: 'title' | 'emblem'; busy: boolean; put: Put }) {
  const items = data.items.filter(i => i.slot === slot && i.goal), worn = data.style[slot]?.id, title = slot === 'title';
  return <>
    <P soft>{title ? '마친 원정의 기록이 쌓이면 칭호를 얻어요. 하나를 골라 여행자 카드에 보여 주세요.' : '업적을 이루면 엠블럼을 얻어요. 여행자 카드의 등급 엠블럼 대신 쓸 수 있어요.'}</P>
    {items.map(i => <Card key={i.id}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        {title ? <Icon name="trophy" size={22} color={i.owned ? color.accentInk : color.faint} active={i.owned} /> : <Emblem id={i.id} level={data.level} size={36} off={!i.owned} />}
        <View style={{ flex: 1, gap: 4, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm }}><P bold>{i.name}</P>{i.fresh && <Pill label="NEW" tone="secondary" />}</View>
          <P soft>{i.hint}</P>
          {!i.owned && <View style={{ flexDirection: 'row' }}><Meter value={(i.count ?? 0) / i.goal!} color={color.accent} /></View>}
          <Text style={{ color: i.owned ? color.primaryInk : color.muted, ...type.label }}>{progressOf(i)}</Text>
        </View>
      </View>
      {i.owned && <Btn small tone={worn === i.id ? 'mint' : 'plain'} icon={worn === i.id ? 'check' : undefined} disabled={busy} label={worn === i.id ? `${title ? '대표 칭호' : '내 엠블럼'} · 해제하기` : title ? '대표 칭호로 쓰기' : '엠블럼으로 쓰기'}
        onPress={() => void put(slot, worn === i.id ? null : i.id)} />}
    </Card>)}
  </>;
}

function Looks({ data, busy, put }: { data: Collection; busy: boolean; put: Put }) {
  const t = useTraveler().data;
  return <>
    {!!t && <Banner t={{ ...t, style: data.style }} />}
    {lookSlots.map(({ slot, none }) => <Section key={slot} title={slotNames[slot]}>
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        <Tile slot={slot} name={none} level={data.level} on={!data.style[slot]} disabled={busy} onPress={() => void put(slot, null)} />
        {data.items.filter(i => i.slot === slot && (i.owned || i.level)).map(i => <Tile key={i.id} slot={slot} item={i} name={i.name} level={data.level} on={data.style[slot]?.id === i.id} disabled={busy || !i.owned} onPress={() => void put(slot, i.id)} />)}
      </View>
    </Section>)}
    <P soft>꾸미기는 나에게만 보이고, 레벨이 올라도 여행 기능은 달라지지 않아요.</P>
  </>;
}

function Tile({ slot, item, name, level, on, disabled, onPress }: { slot: Slot; item?: Item; name: string; level: number; on: boolean; disabled: boolean; onPress: () => void }) {
  const locked = !!item && !item.owned;
  return <Pressable accessibilityRole="radio" accessibilityLabel={[name, item && locked ? progressOf(item) : '', item?.fresh ? '새로 얻음' : ''].filter(Boolean).join(', ')} accessibilityState={{ checked: on, disabled }} disabled={disabled || on} onPress={onPress}
    style={{ width: 84, minHeight: 104, alignItems: 'center', gap: 4, padding: 6, borderRadius: radius.md, borderWidth: 2, borderColor: on ? color.primary : color.line, backgroundColor: on ? color.primarySoft : color.surface }}>
    <View style={{ width: 68, height: 48, borderRadius: radius.sm, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', opacity: locked ? 0.45 : 1 }}><Sample slot={slot} id={item?.id} level={level} /></View>
    <Text numberOfLines={2} lineBreakStrategyIOS="hangul-word" style={[{ color: color.text, ...type.caption, textAlign: 'center' }, wholeWords]}>{name}</Text>
    {locked ? <Text style={{ color: color.muted, ...type.caption }}>{`Lv.${item.level}`}</Text> : on ? <Text style={{ color: color.primaryInk, ...type.caption }}>사용 중</Text>
      : item?.fresh ? <Text style={{ color: color.secondaryInk, ...type.caption }}>NEW</Text> : null}
  </Pressable>;
}

function Sample({ slot, id, level }: { slot: Slot; id?: string; level: number }) {
  const fill = (backgroundColor: string) => ({ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor } as const);
  switch (slot) {
    case 'background': return <View style={fill((cards[id ?? ''] ?? cards['']!).bg)}><CardArt id={id} /></View>;
    case 'frame': return <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: color.sunken }}><Ring id={id} size={44} /></View>;
    case 'emblem': return <Emblem id={id} level={level} size={38} />;
    case 'passport': return <View style={{ width: 34, height: 46, borderRadius: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: (passports[id ?? ''] ?? passports['']!).bg }}>
      <Icon name="index" size={18} color={(passports[id ?? ''] ?? passports['']!).ink} active /></View>;
    case 'map': { const m = maps[id ?? ''] ?? maps['']!; return <View style={[fill(m.sea), { alignItems: 'center', justifyContent: 'center' }]}><Icon name="map" size={26} color={m.dot} active /></View>; }
    case 'stamp': return <View style={{ width: 42, height: 42, borderRadius: 21, borderWidth: 3, borderColor: id ? '#D9A21B' : color.primary, backgroundColor: id ? color.accentSoft : color.surface }} />;
    default: return id ? <Icon name={slot === 'effect' ? 'star' : icons[id] ?? 'sparkle'} size={28} color={color.accentInk} active /> : <Icon name="close" size={22} color={color.faint} />;
  }
}
