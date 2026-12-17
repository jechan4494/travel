import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { member } from '@/types/adventure';
import { dex, stamps, teamGoals } from '../dex';
import { useGame } from '../game';
import { categories } from '../places';
import { Btn, Card, Chip, Meter, P, Row, g } from '../ui';

type Tab = 'stamps' | 'food' | 'sight' | 'shop' | 'goals';
const tabs: { id: Tab; label: string }[] = [
  { id: 'stamps', label: '🏅 스탬프' }, { id: 'food', label: '🍜 음식' }, { id: 'sight', label: '🏯 관광' },
  { id: 'shop', label: '🛍️ 쇼핑' }, { id: 'goals', label: '🏆 업적' },
];
const day = (iso: string) => iso.slice(0, 10);

export function DexPanel() {
  const game = useGame();
  const [tab, setTab] = useState<Tab>('stamps');
  if (!game.ready) return <P soft>여행을 선택하면 도감이 열려요.</P>;
  const { data } = game.ready;
  return <>
    <Row>{tabs.map(t => <Chip key={t.id} label={t.label} active={tab === t.id} onPress={() => setTab(t.id)} />)}</Row>
    {tab === 'stamps' && <Stamps />}
    {(tab === 'food' || tab === 'sight' || tab === 'shop') && <Collection kind={tab} />}
    {tab === 'goals' && <>
      <P bold>👫 우리의 공동 목표</P>
      {teamGoals(data).map(a => <Card key={a.name} tone={a.done ? 'butter' : 'plain'}>
        <Row><P bold>{a.done ? '🏆' : '🔒'} {a.name}</P><P soft>{a.detail}</P></Row>
        <Row style={{ flexWrap: 'nowrap' }}><Meter value={a.value / a.goal} color={a.done ? g.butter : g.lilac} />
          <P soft>{a.value}/{a.goal}</P></Row>
      </Card>)}
      <P bold>🎖️ 내가 받은 배지</P>
      {data.badges.length ? <Row>{data.badges.map(b => <Chip key={b} label={'✦ ' + b} tone="butter" active onPress={() => {}} />)}</Row>
        : <P soft>퀘스트를 완료하고 기록을 남기면 배지를 받아요.</P>}
    </>}
    <Btn tone="lilac" label="🎬 여행 리플레이 보기" onPress={() => game.open({ type: 'replay' })} />
  </>;
}

function Stamps() {
  const game = useGame();
  const data = game.ready!.data;
  const rows = stamps(data);
  const located = data.places.filter(p => p.lat != null).length;
  return <>
    <P soft>방문한 장소 {rows.length} / 저장한 장소 {located}</P>
    {!rows.length && <P soft>장소에 체크인하거나 기록을 남기면 스탬프가 찍혀요.</P>}
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {rows.map(({ place, at, by }) => (
        <Pressable key={place.id} accessibilityRole="button" onPress={() => {
          if (place.lat != null && place.lng != null) game.focus([place.lng, place.lat], 17);
          game.open({ type: 'place', saved: place.id });
        }} style={{ width: 96, alignItems: 'center', gap: 2, padding: 8, borderRadius: 18, backgroundColor: g.butterSoft,
          borderWidth: 2, borderColor: '#F2D27A', borderStyle: 'dashed' }}>
          <Text style={{ fontSize: 30 }}>{categories[place.category].emoji}</Text>
          <Text numberOfLines={2} style={{ color: g.ink, fontWeight: '800', fontSize: 12, textAlign: 'center' }}>
            {place.label || place.name || '장소'}</Text>
          <Text style={{ color: g.soft, fontSize: 10 }}>{day(at)}</Text>
          <Text style={{ fontSize: 10 }}>{by.length > 1 ? '👫' : '🙋'}</Text>
        </Pressable>
      ))}
    </View>
  </>;
}

function Collection({ kind }: { kind: 'food' | 'sight' | 'shop' }) {
  const game = useGame();
  const data = game.ready!.data;
  const rows = dex(data.experiences, kind);
  const spent = new Map<string, number>();
  if (kind === 'shop') for (const e of data.experiences) if (e.kind === 'shop' && e.amount != null && e.currency)
    spent.set(e.currency, (spent.get(e.currency) ?? 0) + Number(e.amount));
  const empty = { food: '먹은 메뉴를 기록하면 음식 도감에 등록돼요.', sight: '관광지에서 한 활동을 기록하면 관광 도감이 채워져요.',
    shop: '산 물건을 기록하면 쇼핑 도감에 모여요.' }[kind];
  return <>
    <P soft>{rows.length}종 수집{spent.size ? ' · 총 ' + [...spent].map(([c, v]) => v.toLocaleString('ko-KR') + ' ' + c).join(', ') : ''}</P>
    {!rows.length && <P soft>{empty}</P>}
    {rows.map((entry, i) => <Card key={entry.key} tone={i % 2 ? 'plain' : 'sky'}>
      <Row><P bold>No.{String(i + 1).padStart(3, '0')}  {entry.title}</P>{entry.count > 1 && <P soft>×{entry.count}</P>}</Row>
      {entry.best != null && <P soft>{'★'.repeat(entry.best)}{'☆'.repeat(5 - entry.best)}</P>}
      <P soft>첫 기록 {day(entry.first)} · {[...new Set(entry.records.map(r => member(data, r.user_id)))].join(', ')}</P>
    </Card>)}
  </>;
}
