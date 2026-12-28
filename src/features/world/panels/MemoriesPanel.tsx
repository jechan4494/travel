import { useEffect, useRef, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { Text } from '@/components/Text';
import { Icon } from '@/components/Icon';
import { PhotoView } from '@/features/collection/Photos';
import { color, radius, spacing, type } from '@/theme/tokens';
import { member, placeName } from '@/types/adventure';
import { byDay, stamps, timeline, type Stop } from '../dex';
import { useGame } from '../game';
import { straight, type LngLat } from '../motion';
import { categories } from '../places';
import { Btn, Card, Chip, P, Row, Rows, Section, Segments } from '../ui';
import { RecordCard, localStamp } from './RecordForm';

type View_ = 'timeline' | 'album' | 'places' | 'replay';

/** 추억: the couple's diary by day, a photo album, places with their stories, and the trip replay. */
export function MemoriesPanel() {
  const game = useGame();
  const [view, setView] = useState<View_>('timeline');
  if (!game.ready) return <P soft>여행을 선택하면 추억이 여기에 쌓여요.</P>;
  return <>
    <Segments value={view} onChange={setView} options={[{ id: 'timeline', label: '타임라인' }, { id: 'album', label: '앨범' },
      { id: 'places', label: '장소' }, { id: 'replay', label: '다시보기' }]} />
    {view === 'timeline' && <Timeline />}
    {view === 'album' && <Album />}
    {view === 'places' && <Places />}
    {view === 'replay' && <Replay />}
  </>;
}

function Empty({ text }: { text: string }) {
  return <Card tone="pink"><P bold>아직 남긴 추억이 없어요</P><P soft>{text}</P></Card>;
}

function Timeline() {
  const game = useGame();
  const { data, trip } = game.ready!;
  const days = byDay(data.experiences);
  const [who, setWho] = useState<string | null>(null);
  if (!days.length) return <Empty text="퀘스트를 완료하거나 장소에서 '기록 쓰기'를 누르면 날짜별로 모여요." />;
  const start = Date.UTC(+trip.start_date.slice(0, 4), +trip.start_date.slice(5, 7) - 1, +trip.start_date.slice(8, 10));
  return <>
    {data.members.length > 1 && <Row>
      <Chip label="모두" active={!who} onPress={() => setWho(null)} />
      {data.members.map(m => <Chip key={m.user_id} label={member(data, m.user_id) + '의 시선'} active={who === m.user_id}
        onPress={() => setWho(m.user_id)} />)}
    </Row>}
    {days.map(({ day, records }) => {
      const n = Math.round((Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10)) - start) / 86400000) + 1;
      const shown = who ? records.filter(r => r.user_id === who || r.together ||
        (data.comments ?? []).some(c => c.experience_id === r.id && c.user_id === who)) : records;
      if (!shown.length) return null;
      return <Section key={day} title={`${n >= 1 ? `Day ${n} · ` : ''}${day.slice(5).replace('-', '월 ')}일`}>
        {shown.map(r => <RecordCard key={r.id} record={r} />)}
      </Section>;
    })}
  </>;
}

function Album() {
  const game = useGame();
  const { data } = game.ready!;
  const { width } = useWindowDimensions();
  const size = Math.floor((Math.min(width, 640) - spacing.lg * 2 - spacing.sm * 2) / 3);
  if (!data.photos.length) return <Empty text="기록에서 '사진 추가'를 누르면 여기 앨범에 모여요." />;
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
    {/* Each picture asks for its own address and is downloaded: only as far as one has scrolled. */}
    <Rows items={data.photos} step={30} row={p => {
      const record = data.experiences.find(e => e.id === p.experience_id);
      return <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={record?.title ?? '여행 사진'}
        onPress={() => record && game.open({ type: 'record', existing: record }, 'full')}
        style={{ width: size, height: size, borderRadius: radius.md, overflow: 'hidden' }}>
        <PhotoView photo={p} square={size} />
      </Pressable>;
    }} />
  </View>;
}

function Places() {
  const game = useGame();
  const { data } = game.ready!;
  const list = stamps(data);
  if (!list.length) return <Empty text="장소에 도착을 기록하면 방문한 곳이 스탬프로 남아요." />;
  return <>{list.map(s => {
    const records = data.experiences.filter(e => e.saved_id === s.place.id);
    const cat = categories[s.place.category];
    return <Pressable key={s.place.id} accessibilityRole="button" accessibilityLabel={placeName(data, s.place.id) + ' 지도에서 보기'}
      onPress={() => {
        if (s.place.lat != null && s.place.lng != null) game.focus([s.place.lng, s.place.lat], 17);
        game.open({ type: 'place', saved: s.place.id }, 'half');
      }}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.lg,
        backgroundColor: pressed ? color.primarySoft : color.surface, borderWidth: 1, borderColor: color.line })}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: s.simulated ? color.holdSoft : color.accent,
        alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={cat.icon} size={20} color={color.text} active />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ color: color.text, ...type.heading }}>{placeName(data, s.place.id)}</Text>
        <Text style={{ color: color.muted, ...type.caption }}>
          {localStamp(s.at)} · {s.by.map(u => member(data, u)).join(', ')}{s.simulated ? ' · 가상 방문' : ''} · 기록 {records.length}</Text>
      </View>
      <Icon name="map" size={18} color={color.muted} />
    </Pressable>;
  })}</>;
}

/** The couple walks the trip again, stop by stop in the order it happened. Pause and speed live on the map. */
function Replay() {
  const game = useGame();
  const [index, setIndex] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const stopped = useRef(false);
  const stops = timeline(game.ready!.data);
  const { stage } = game;
  useEffect(() => () => { stopped.current = true; }, []);

  async function play(from = 0) {
    if (stops.length < 2) return;
    stopped.current = false;
    setPlaying(true);
    const ids = stage.frame().actors.map(a => a.id);
    const at = (s: Stop): LngLat => [s.place.lng, s.place.lat];
    const say = (i: number) => {
      const s = stops[i]!;
      const record = s.records[0];
      stage.say(ids[0]!, `${i + 1}. ${s.place.label || s.place.name}`, 2600);
      if (record) {
        game.toast([record.title ?? record.activity, record.body].filter(Boolean).join(' — ') || '기록 ' + s.records.length + '개');
        stage.perform(ids, record.kind === 'food' ? 'eat' : 'photo', 1800);
      }
    };
    stage.place(ids, at(stops[from]!));
    game.focus(at(stops[from]!), 16);
    game.open({ type: 'memories' }, 'peek');
    setIndex(from);
    say(from);
    await new Promise(r => setTimeout(r, 1600));
    for (let i = from + 1; i < stops.length && !stopped.current; i++) {
      const arrived = await new Promise<boolean>(resolve =>
        stage.travel(ids, straight(at(stops[i - 1]!), at(stops[i]!), 30), () => resolve(true), () => resolve(false)));
      if (!arrived) { stopped.current = true; break; }
      setIndex(i);
      say(i);
      await new Promise(r => setTimeout(r, 1400 / stage.speed));
    }
    setPlaying(false);
    if (!stopped.current) stage.cheer(ids);
  }

  if (stops.length < 2) return <Empty text="방문하거나 기록한 장소가 2곳 이상 생기면 함께 걸은 길을 다시 걸어볼 수 있어요." />;
  return <>
    <Card tone="butter">
      <P bold>{stops.length}곳 · {stops[0]!.at.slice(5, 10).replace('-', '/')} ~ {stops.at(-1)!.at.slice(5, 10).replace('-', '/')}</P>
      <P soft>지난 여행 경로를 시간 순서로 다시 걸어요. 재생하면 지도 위에 일시정지·배속 버튼이 나타나요. 실제 GPS 기록이 아니라 장소와 장소를 잇는 선이에요.</P>
      <Row>
        <Btn grow label={playing ? '재생 중' : index >= 0 ? '처음부터 다시' : '다시보기 시작'} icon="play" disabled={playing} onPress={() => void play(0)} />
        {playing && <Btn tone="plain" label="멈추기" icon="close" onPress={() => { stopped.current = true; stage.stop(); }} />}
      </Row>
    </Card>
    {stops.map((s, i) => <Pressable key={s.place.id + s.at} accessibilityRole="button" disabled={playing}
      accessibilityLabel={`${i + 1}번째 장소 ${s.place.label || s.place.name}부터 재생`} onPress={() => void play(Math.min(i, stops.length - 2))}
      style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center', minHeight: 44 }}>
      <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center',
        backgroundColor: i === index ? color.primary : i < index ? color.secondarySoft : color.line }}>
        <Text style={{ color: i === index ? color.onPrimary : color.text, fontWeight: '800', fontSize: 12 }}>{i + 1}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ color: color.text, ...type.body, fontWeight: i === index ? '900' : '600' }}>{s.place.label || s.place.name}</Text>
        <Text style={{ color: color.muted, ...type.caption }}>{localStamp(s.at)}{s.records.length ? ` · 기록 ${s.records.length}` : ''}</Text>
      </View>
    </Pressable>)}
  </>;
}
