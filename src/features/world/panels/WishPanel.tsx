import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import { Icon } from '@/components/Icon';
import { iga } from '@/lib/korean';
import { read, remember } from '@/services/offline';
import { color, radius, spacing, type } from '@/theme/tokens';
import { member, type Saved } from '@/types/adventure';
import { located } from '../dex';
import { useGame, type Game } from '../game';
import { searchPlaces } from '../network';
import { categories, type Picked } from '../places';
import { Btn, Card, Input, P, Pill, Row } from '../ui';

/** 가고 싶은 곳: the trip's favorite places, newest first (the snapshot lists places oldest first). */
export const wishesOf = (places: Saved[]) => places.filter(p => p.favorite).reverse();
/** Saved for the trip but not on the list, such as places picked before picking put them there. */
const othersOf = (places: Saved[]) => places.filter(p => !p.favorite && p.category !== 'stay' && p.status !== 'visited').reverse();
/** Who put it on the list, as far as is known: the last to touch it. */
const byWhom = (w: Saved) => w.updated_by ?? w.created_by;

const seenKey = (me: string, trip: string) => `wish-seen-${me}-${trip}`;
/** Wishes the partner added that I have not looked at yet. The first time, everything counts as seen. */
export function unseenWishes(game: Game): Saved[] {
  const ready = game.ready;
  if (!ready) return [];
  const wishes = wishesOf(ready.data.places);
  const seen = read<string[]>(seenKey(game.me, ready.trip.id));
  if (!seen) { remember(seenKey(game.me, ready.trip.id), wishes.map(w => w.id)); return []; }
  return wishes.filter(w => byWhom(w) && byWhom(w) !== game.me && !seen.includes(w.id));
}
function markSeen(game: Game) {
  const ready = game.ready;
  if (ready) remember(seenKey(game.me, ready.trip.id), wishesOf(ready.data.places).map(w => w.id));
}

/** Home banner: the partner added places they want to go. */
export function WishNews() {
  const game = useGame();
  const fresh = unseenWishes(game);
  if (!fresh.length || !game.ready) return null;
  const who = member(game.ready.data, byWhom(fresh[0]!)!);
  const first = fresh[0]!.label || fresh[0]!.name || '새 장소';
  return <Card tone="pink">
    <P bold>{iga(who)} 가고 싶은 곳을 추가했어요</P>
    <P soft>{fresh.length > 1 ? `「${first}」 외 ${fresh.length - 1}곳` : `「${first}」`}</P>
    <Btn small tone="pink" icon="heart" label="가고 싶은 곳 보러 가기" onPress={() => game.open({ type: 'wishes' }, 'full')} />
  </Card>;
}

type Candidate = { line: string; pick: (Picked & { address?: string }) | null; on: boolean };

export function WishPanel() {
  const game = useGame();
  const ready = game.ready;
  const [text, setText] = useState('');
  const [found, setFound] = useState<Candidate[] | null>(null);
  const [working, setWorking] = useState(false);
  // What was new when I opened this stays marked until I leave; looking at it counts as seen.
  const [fresh] = useState(() => new Set(unseenWishes(game).map(w => w.id)));
  useEffect(() => { markSeen(game); });
  if (!ready) return <P soft>여행을 선택하면 가고 싶은 곳을 모을 수 있어요.</P>;
  const { data, trip, act } = ready;
  const wishes = wishesOf(data.places), others = othersOf(data.places);
  const lines = [...new Set(text.split(/\n|,/).map(l => l.trim()).filter(Boolean))].slice(0, 20);

  async function look() {
    setWorking(true);
    const near = game.center ?? game.stage.get(game.me)?.point ?? null;
    const out: Candidate[] = [];
    for (const line of lines) {
      // One at a time: the OpenStreetMap search asks for at most one request a second.
      const rows = await searchPlaces(line, near, trip.country).catch(() => []);
      out.push({ line, pick: rows[0] ?? null, on: !!rows[0] });
      setFound([...out]);
      await new Promise(r => setTimeout(r, 1100));
    }
    setWorking(false);
  }

  async function add() {
    if (!found) return;
    setWorking(true);
    let added = 0;
    for (const c of found.filter(c => c.on && c.pick)) {
      const id = await game.saveSpot(c.pick!);
      const place = id ? game.savedPlace(id) : undefined;
      if (id && !place?.favorite && await act('place', { id, label: place?.label ?? '', favorite: true })) added++;
      else if (id && place?.favorite) added++;
    }
    await game.state.query.refetch();
    setWorking(false);
    setFound(null);
    setText('');
    game.toast(added ? `가고 싶은 곳 ${added}곳을 추가했어요. 메이트들에게도 알림이 가요` : '추가하지 못했어요');
  }

  function show(place: Saved) {
    if (located(place)) game.focus([place.lng, place.lat], 16.5);
    game.open({ type: 'place', saved: place.id }, 'half');
  }

  return <>
    <Card>
      <P bold>목록으로 한 번에 추가</P>
      <P soft>가고 싶은 곳을 한 줄에 하나씩 적어요. 한국어로 써도 여행지에서 찾아 줘요. 추가하면 메이트들에게 알림이 가요.</P>
      <Input label="가고 싶은 곳 목록" value={text} onChangeText={setText} multiline numberOfLines={5}
        placeholder={'도톤보리\n오사카성\n구로몬 시장'} style={{ minHeight: 120, textAlignVertical: 'top' }} />
      <Btn icon="search" label={working && !found?.length ? '찾는 중…' : `${lines.length || ''}곳 찾아보기`.trim()}
        disabled={working || !lines.length} onPress={() => void look()} />
    </Card>

    {found && <Card tone="butter">
      <P bold>찾은 곳 · 확인하고 추가해요</P>
      {found.map((c, i) => <Pressable key={c.line} accessibilityRole="checkbox" accessibilityState={{ checked: c.on, disabled: !c.pick }}
        accessibilityLabel={`${c.line}: ${c.pick?.name ?? '못 찾음'}`} disabled={!c.pick}
        onPress={() => setFound(found.map((x, j) => j === i ? { ...x, on: !x.on } : x))}
        style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.sm, borderRadius: radius.md,
          backgroundColor: c.on ? color.surface : 'transparent' }}>
        <Icon name={c.on ? 'check' : 'close'} size={20} color={c.on ? color.primary : color.faint} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: color.text, ...type.label }}>{c.pick?.name ?? c.line}</Text>
          <Text style={{ color: color.muted, ...type.caption }}>
            {c.pick ? [categories[c.pick.category].label, c.pick.address].filter(Boolean).join(' · ') : `「${c.line}」을(를) 찾지 못했어요`}
          </Text>
        </View>
      </Pressable>)}
      {working && <ActivityIndicator color={color.primary} />}
      <Row>
        <Btn grow tone="pink" icon="heart" label={`${found.filter(c => c.on).length}곳 추가하고 알리기`}
          disabled={working || !found.some(c => c.on)} onPress={() => void add()} />
        <Btn grow tone="plain" label="취소" disabled={working} onPress={() => setFound(null)} />
      </Row>
    </Card>}

    <Card>
      <P bold>가고 싶은 곳 {wishes.length}</P>
      {!wishes.length && <P soft>아직 없어요. 위에 목록을 적거나, 지도에서 장소를 열고 ‘가고 싶은 곳에 추가’를 눌러요.</P>}
      {wishes.map(w => <Pressable key={w.id} accessibilityRole="button" accessibilityLabel={`가고 싶은 곳 ${w.label || w.name}`}
        onPress={() => show(w)} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.sm,
          borderRadius: radius.md, backgroundColor: fresh.has(w.id) ? color.primarySoft : 'transparent' }}>
        <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: categories[w.category].color,
          alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={categories[w.category].icon} size={20} color="#FFFFFF" active />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: color.text, ...type.label }}>{w.label || w.name}</Text>
          <Text style={{ color: color.muted, ...type.caption }}>
            {categories[w.category].label}{w.created_by ? ` · ${w.created_by === game.me ? '내가' : iga(member(data, w.created_by))} 추가` : ''}
          </Text>
        </View>
        {fresh.has(w.id) && <Pill label="NEW" tone="accent" />}
        <Icon name="chevron" size={18} color={color.faint} />
      </Pressable>)}
    </Card>
    {others.length > 0 && <Card>
      <P bold>저장만 해 둔 곳 {others.length}</P>
      <P soft>별을 누르면 가고 싶은 곳에 담겨요.</P>
      {others.map(o => <View key={o.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Pressable accessibilityRole="button" accessibilityLabel={`저장한 곳 ${o.label || o.name}`} onPress={() => show(o)} style={{ flex: 1, minHeight: 48, justifyContent: 'center' }}>
          <Text style={{ color: color.text, ...type.label }}>{o.label || o.name}</Text>
          <Text style={{ color: color.muted, ...type.caption }}>{categories[o.category].label}{o.created_by ? ` · ${o.created_by === game.me ? '내가' : iga(member(data, o.created_by))} 저장` : ''}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`${o.label || o.name} 가고 싶은 곳에 담기`} disabled={ready.busy}
          onPress={() => void act('place', { id: o.id, label: o.label ?? '', favorite: true })} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center', opacity: ready.busy ? 0.5 : 1 }}>
          <Icon name="star" size={22} color={color.muted} /></Pressable>
      </View>)}
    </Card>}
  </>;
}
