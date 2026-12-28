import { router } from 'expo-router';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import { Screen } from '@/components/Screen';
import { Action } from '@/components/Controls';
import { Landscape } from '@/components/Landscape';
import { useColors } from '@/stores/appearance';
import { useTrips } from './useTrips';
import { status } from './model';
import { Account } from '@/features/auth/Account';
import { Failed, Loading } from '@/features/world/ui';
import { configured } from '@/services/api';
import { useSelection } from '@/stores/selection';
import { useAdventure } from './useAdventure';
import { JoinBox, Party } from './Party';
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
    <Screen modal title="여행 선택">
      <View style={{ height: 190, borderRadius: 26, overflow: 'hidden' }}><Landscape /></View>
      <Account />
      {!configured && <Text style={{ color: c.muted }}>FastAPI 서버 주소 설정이 필요합니다.</Text>}
      <Action secondary title="여행 준비 가이드" onPress={() => router.push('/trip')} />
    </Screen>
  );
  return (
    <Screen modal title="여행 선택" virtual>
      <Text style={{ color: c.accent, fontWeight: '700' }}>
        {network.isConnected === false || network.isInternetReachable === false
          ? '오프라인 · 마지막으로 동기화한 여행' : '계정에 저장된 여행'}
      </Text>
      {query.isPending && <Loading />}
      {query.isError && <Failed title="여행 목록을 불러오지 못했어요" busy={query.isFetching} onRetry={() => void query.refetch()} />}
      {!query.isError && query.data?.length === 0 && <>
        <View style={{ height: 220, borderRadius: 26, overflow: 'hidden' }}><Landscape /></View>
        <Text style={{ color: c.ink, fontWeight: '800', fontSize: 24 }}>첫 여행을 준비해 보세요</Text>
        <Text style={{ color: c.muted }}>아직 등록한 여행이 없어요. 여행지와 날짜부터 정해 볼까요?</Text>
      </>}
      <Action title="새 여행 만들기" onPress={() => router.push('/trip/edit')} />
      <JoinBox user={id} />
      <Party state={state} />
      {/* The trip on the map comes first and is unmistakable; the others are one tap from switching. */}
      {[...(query.data ?? [])].sort((a, b) => Number(b.id === state.trip?.id) - Number(a.id === state.trip?.id)).map(t => {
        const current = state.trip?.id === t.id;
        const cover = current ? state.data?.photos.find(p => p.cover) : undefined;
        return (
          <View key={t.id} accessibilityLabel={current ? `지금 보고 있는 여행 ${t.name}` : t.name}
            style={{ padding: 18, gap: 12, backgroundColor: c.surface, borderRadius: 22,
              borderWidth: current ? 3 : 1, borderColor: current ? c.action : c.line }}>
            {current && <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6,
              backgroundColor: c.action, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
              <Text style={{ color: c.onAction, fontWeight: '800', fontSize: 13 }}>✓ 지금 보고 있는 여행</Text>
            </View>}
            <Text style={{ color: c.ink, fontSize: 22, fontWeight: '800' }}>{t.name}</Text>
            <View style={{ gap: 4 }}>
              <Text style={{ color: c.ink, fontSize: 15, fontWeight: '600' }}>📍 {t.country} · {t.city}</Text>
              <Text style={{ color: c.ink, fontSize: 15, fontWeight: '600' }}>🗓️ {t.start_date.replace(/-/g, '.')} – {t.end_date.replace(/-/g, '.')}</Text>
              <Text style={{ color: c.accent, fontWeight: '700' }}>{status(t)}</Text>
            </View>
            {current && state.data && <>
              {cover && <PhotoView photo={cover} />}
              <Summary data={state.data} />
            </>}
            <Action title={current ? '🗺️ 지도로 돌아가기' : '이 여행으로 바꾸기'} onPress={() => {
              select(id, t.id);
              router.dismissTo('/');
            }} />
            {id === t.owner_id && <Action secondary title="메이트 초대 · 참여 요청 보기" onPress={() => {
              select(id, t.id);
              router.dismissTo({ pathname: '/', params: { tab: 'us', at: String(Date.now()) } });
            }} />}
            {id === t.owner_id && <Action secondary title="여행 편집"
              onPress={() => router.push({ pathname: '/trip/edit', params: { trip: t.id } })} />}
          </View>
        );
      })}
      <Action secondary title="여행 준비 가이드" onPress={() => router.push('/trip')} />
    </Screen>
  );
}
