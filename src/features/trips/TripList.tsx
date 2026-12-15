import { router } from 'expo-router';
import { ActivityIndicator, Text, View } from 'react-native';
import { Screen } from '@/components/Screen';
import { Action } from '@/components/Controls';
import { Landscape } from '@/components/Landscape';
import { useColors } from '@/stores/appearance';
import { useTrips } from './useTrips';
import { status } from './model';
import { Account } from '@/features/auth/Account';
import { configured } from '@/services/api';
import { useSelection } from '@/stores/selection';
import { useAdventure } from './useAdventure';
import { Party } from './Party';
import { PhotoView } from '@/features/collection/Photos';
import { Summary } from '@/features/gamification/Summary';
import { useNetworkState } from 'expo-network';

export default function TripList() {
  const { query, id } = useTrips();
  const c = useColors();
  const state = useAdventure();
  const select = useSelection(s => s.select);
  const network = useNetworkState();
  if (!id || !configured) return (
    <Screen title="탐험">
      <View style={{ height: 190, borderRadius: 26, overflow: 'hidden' }}><Landscape /></View>
      <Account />
      {!configured && <Text style={{ color: c.muted }}>FastAPI 서버 주소 설정이 필요합니다.</Text>}
      <Action secondary title="여행 준비 가이드" onPress={() => router.push('/trip')} />
    </Screen>
  );
  return (
    <Screen title="탐험" virtual>
      <Text style={{ color: c.accent, fontWeight: '700' }}>
        {network.isConnected === false || network.isInternetReachable === false
          ? '오프라인 · 마지막으로 동기화한 여행' : '계정에 저장된 여행'}
      </Text>
      {query.isPending && <ActivityIndicator color={c.ink} />}
      {query.isError && <Action title="목록을 불러오지 못했어요 · 다시 시도" onPress={() => query.refetch()} />}
      {query.data?.length === 0 && <>
        <View style={{ height: 220, borderRadius: 26, overflow: 'hidden' }}><Landscape /></View>
        <Text style={{ color: c.ink, fontWeight: '800', fontSize: 24 }}>첫 여행을 준비해 보세요</Text>
        <Text style={{ color: c.muted }}>아직 등록한 여행이 없어요. 여행지와 날짜부터 정해 볼까요?</Text>
      </>}
      <Action title="새 여행 만들기" onPress={() => router.push('/trip/edit')} />
      <Party state={state} />
      {query.data?.map(t => (
        <View key={t.id} style={{ padding: 18, gap: 12, backgroundColor: c.surface, borderRadius: 22 }}>
          <Text style={{ color: c.accent }}>{status(t)} · {t.country} · {t.city}</Text>
          <Text style={{ color: c.ink, fontSize: 22, fontWeight: '700' }}>{t.name}</Text>
          <Text style={{ color: c.muted }}>{t.start_date} — {t.end_date}</Text>
          {state.trip?.id === t.id ? <>
            <Text style={{ color: c.accent }}>선택한 여행</Text>
            {state.data && <>
              <PhotoView photo={state.data.photos.find(p => p.cover)} />
              <Summary data={state.data} />
            </>}
          </> : <Action secondary title="이 여행 선택" onPress={() => select(id, t.id)} />}
          <Action title="여행 지도" onPress={() => {
            select(id, t.id);
            router.push({ pathname: '/place/map', params: { trip: t.id } });
          }} />
          {id === t.owner_id && <Action secondary title="여행 편집"
            onPress={() => router.push({ pathname: '/trip/edit', params: { trip: t.id } })} />}
        </View>
      ))}
      <Action secondary title="여행 준비 가이드" onPress={() => router.push('/trip')} />
    </Screen>
  );
}
