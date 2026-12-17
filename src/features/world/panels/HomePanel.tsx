import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Image, Pressable, Text, View } from 'react-native';
import { Account } from '@/features/auth/Account';
import { configured } from '@/services/api';
import { cloud } from '@/lib/cloud';
import { placeName } from '@/types/adventure';
import { stamps } from '../dex';
import { useGame } from '../game';
import { searchPlaces } from '../network';
import { scene } from '../sprite-assets';
import { categories, type Picked } from '../places';
import { Btn, Card, H, Input, P, Row, g } from '../ui';

export function HomePanel() {
  const game = useGame();
  const { me, ready, state } = game;
  if (!cloud || !configured) return <Card tone="butter">
    <P bold>서버 연결 설정이 필요해요</P>
    <P soft>.env의 Supabase 주소·공개 키와 FastAPI 주소(EXPO_PUBLIC_API_URL)를 확인하세요.</P>
  </Card>;
  if (!me) return <>
    <Image source={scene} accessibilityLabel="오사카 벚꽃 아래의 두 사람" resizeMode="cover"
      style={{ width: '100%', aspectRatio: 1.5, borderRadius: 18, borderWidth: 3, borderColor: '#4E3D55' }} />
    <Card tone="pink">
      <H>둘이 함께하는 여행 모험 🗺️</H>
      <P soft>로그인하면 여행 지도, 퀘스트, 추억 기록이 두 사람의 휴대폰에서 함께 움직여요.</P>
    </Card>
    <Account />
  </>;
  if (!state.trip) return <Card tone="mint">
    <H>첫 모험을 시작해요</H>
    <P soft>여행을 만들거나, 파트너에게 받은 초대 코드로 참여하세요.</P>
    <Btn label="여행 만들기 · 참여하기" tone="mint" onPress={() => router.push('/trips')} />
  </Card>;
  if (!ready) return state.query.isError
    ? <Btn label="여행을 불러오지 못했어요 · 다시 시도" onPress={() => state.query.refetch()} />
    : <ActivityIndicator color={g.pink} />;
  const { data } = ready;
  const open = data.quests.filter(q => q.status !== 'COMPLETED' && q.status !== 'SKIPPED');
  const visitedCount = stamps(data).length;
  return <>
    <Search />
    <Row>
      <Card tone="butter"><P bold>📜 진행 중 {open.length}</P></Card>
      <Card tone="mint"><P bold>🏅 스탬프 {visitedCount}</P></Card>
      <Card tone="sky"><P bold>✍️ 기록 {data.experiences.length}</P></Card>
    </Row>
    {state.queue.length > 0 && <Card tone="pink"><P>📶 완료 {state.queue.length}건이 동기화를 기다리고 있어요. 퀘스트 패널에서 확인하세요.</P></Card>}
    {open.slice(0, 3).map(q => (
      <Card key={q.id}>
        <P bold>{q.kind === 'MAIN' ? '⭐' : '•'} {q.name}</P>
        {q.saved_id && <P soft>📍 {placeName(data, q.saved_id)}</P>}
        <Row>
          <Btn small tone="mint" label="완료!" disabled={state.busy} onPress={() => game.complete(q)} />
          {q.saved_id && <Btn small tone="plain" label="장소 보기" onPress={() => {
            const p = game.savedPlace(q.saved_id);
            if (p?.lat != null && p.lng != null) game.focus([p.lng, p.lat], 17);
            game.open({ type: 'place', saved: q.saved_id! });
          }} />}
        </Row>
      </Card>
    ))}
    <Btn label="+ 자유 퀘스트 만들기" tone="butter" onPress={() => game.open({ type: 'quest-edit' })} />
    <Card>
      <P soft>💡 지도의 가게·명소 아이콘을 누르거나, 빈 곳을 눌러 나만의 장소를 만들 수 있어요.</P>
    </Card>
    <Row>
      <Btn small tone="lilac" label="🎬 리플레이" onPress={() => game.open({ type: 'replay' })} />
      <Btn small tone="plain" label="📒 추억 앨범" onPress={() => router.push('/journal')} />
      <Btn small tone="plain" label="🗓 일정" onPress={() => router.push('/itinerary')} />
      <Btn small tone="plain" label="💰 경비" onPress={() => router.push('/expenses')} />
    </Row>
  </>;
}

function Search() {
  const game = useGame();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [results, setResults] = useState<(Picked & { address: string })[] | null>(null);
  async function run() {
    if (text.trim().length < 2 || busy) return;
    setBusy(true);
    setError('');
    try {
      const rows = await searchPlaces(text, game.center);
      setResults(rows);
      game.showResults(rows);
      if (rows[0]) game.focus([rows[0].lng, rows[0].lat], 15.5);
    } catch {
      setError('검색하지 못했어요. 연결을 확인하고 다시 시도하세요.');
    } finally { setBusy(false); }
  }
  return <View style={{ gap: 8 }}>
    <Row style={{ flexWrap: 'nowrap' }}>
      <View style={{ flex: 1 }}>
        <Input label="장소 검색 (OpenStreetMap)" value={text} maxLength={100} placeholder="예: 도톤보리, 이치란 라멘"
          returnKeyType="search" onChangeText={setText} onSubmitEditing={run} />
      </View>
      <View style={{ paddingTop: 18 }}><Btn label={busy ? '…' : '검색'} disabled={busy || text.trim().length < 2} onPress={run} /></View>
    </Row>
    {!!error && <P soft>{error}</P>}
    {results?.length === 0 && <P soft>검색 결과가 없어요. 다른 이름이나 현지어로 찾아보세요.</P>}
    {results?.map(r => (
      <Pressable key={(r.osm_ref ?? '') + r.name + r.lat} accessibilityRole="button" onPress={() => {
        game.focus([r.lng, r.lat], 17);
        game.open({ type: 'place', picked: r });
      }} style={{ backgroundColor: g.paper, borderRadius: 14, padding: 10, borderWidth: 1.5, borderColor: g.line }}>
        <Text style={{ color: g.ink, fontWeight: '800' }}>{categories[r.category].emoji} {r.name}</Text>
        {!!r.address && <Text style={{ color: g.soft, fontSize: 12 }}>{r.address}</Text>}
      </Pressable>
    ))}
    {!!results?.length && <Btn small tone="plain" label="검색 결과 지우기" onPress={() => { setResults(null); game.showResults([]); }} />}
  </View>;
}
