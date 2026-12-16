import { useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { Action, Field } from '@/components/Controls';
import { Screen } from '@/components/Screen';
import { usePlaces, type PlaceRequest } from '@/features/places/usePlaces';
import { useTrips } from '@/features/trips/useTrips';
import { placeName } from '@/types/adventure';
import { useAdventure } from '@/features/trips/useAdventure';
import { useColors } from '@/stores/appearance';

export default function TripMapWeb() {
  const { trip } = useLocalSearchParams<{ trip: string }>();
  const trips = useTrips();
  const current = trips.query.data?.find(item => item.id === trip);
  const state = useAdventure(trip);
  const [request, setRequest] = useState<PlaceRequest | null>(null);
  const [text, setText] = useState('');
  const [selected, setSelected] = useState('');
  const [notice, setNotice] = useState('');
  const [center, setCenter] = useState<{ latitude: number; longitude: number } | null>(null);
  const c = useColors();
  const places = usePlaces(trip ?? '', request);
  const active = places.search.data?.find(place => place.id === selected);

  if (!trip || !current) return <Screen modal title="장소 찾기">
    <Text style={{ color: c.ink }}>여행 정보를 불러올 수 없습니다.</Text>
    <Action title="돌아가기" onPress={() => router.back()} />
  </Screen>;

  const search = (value: PlaceRequest) => {
    setNotice(''); setSelected(''); setRequest(value);
  };
  const locate = () => {
    if (!navigator.geolocation) { setNotice('이 브라우저에서는 현재 위치를 사용할 수 없습니다.'); return; }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => { const point = { latitude: coords.latitude, longitude: coords.longitude };
        setCenter(point); search({ center: point, category: 'restaurant' }); },
      () => setNotice('위치 권한을 허용하거나 장소 이름을 검색해 주세요.'),
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 60000 },
    );
  };
  return <Screen modal title="장소 찾기">
    <View style={{ gap: 12 }}>
      <Text style={{ color: c.ink }}>지도는 Google Maps 웹에서 열립니다. 음식점 검색은 현재 위치 주변 1km를 조회합니다.</Text>
      <Action title="Google Maps에서 여행지 열기" onPress={() => Linking.openURL(
        'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(current.country + ' ' + current.city))} />
      <Field label="장소 또는 주소 검색" maxLength={100} value={text} onChangeText={setText}
        onSubmitEditing={() => text.trim().length >= 2 && search({ text: text.trim() })} />
      <Action title="장소 검색" disabled={text.trim().length < 2} onPress={() => search({ text: text.trim() })} />
      <Action secondary title="현재 위치 주변 음식점" onPress={locate} />
      {center && <Text style={{ color: c.muted }}>현재 위치 기준으로 반경 1km 안의 음식점을 검색합니다.</Text>}
      {!!notice && <Text style={{ color: c.ink }}>{notice}</Text>}
      {places.search.isFetching && <Text style={{ color: c.muted }}>검색 중…</Text>}
      {places.search.isError && <Text style={{ color: c.ink }}>검색할 수 없습니다. 로그인과 네트워크 연결을 확인해 주세요.</Text>}
      {places.search.data?.map(place => <Action key={place.id} secondary title={
        place.displayName.text + (place.formattedAddress ? ' · ' + place.formattedAddress : '')
      } onPress={() => setSelected(place.id)} />)}
      {active && <View style={{ gap: 8, paddingVertical: 8 }}>
        <Text style={{ color: c.ink, fontWeight: '800' }}>{active.displayName.text}</Text>
        {!!active.formattedAddress && <Text style={{ color: c.muted }}>{active.formattedAddress}</Text>}
        {active.rating != null && <Text style={{ color: c.muted }}>★ {active.rating}
          {active.userRatingCount ? ` (${active.userRatingCount.toLocaleString('ko-KR')})` : ''}</Text>}
        <Action title={places.saved.data?.some(row => row.places.google_id === active.id) ? '저장 취소' : '여행에 저장'}
          disabled={!places.saved.data || places.change.isPending || !!state.data?.visits.some(v =>
            v.saved_id === state.data?.places.find(p => p.google_id === active.id)?.id)}
          onPress={() => places.change.mutate(active.id)} />
        <Action secondary title="이 장소를 Google Maps에서 열기" onPress={() => Linking.openURL(
          'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(active.displayName.text) +
          '&query_place_id=' + encodeURIComponent(active.id))} />
      </View>}
      {state.data?.places.map(place => <Action key={place.id} secondary title={'저장됨 · ' + placeName(state.data!, place.id)}
        onPress={() => search({ id: place.google_id })} />)}
    </View>
  </Screen>;
}
