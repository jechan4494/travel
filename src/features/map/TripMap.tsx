import Constants from 'expo-constants';
import * as Location from 'expo-location';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Image, Linking, Platform, ScrollView, Text, View, PanResponder, useWindowDimensions } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/services/api';
import { useAdventure } from '@/features/trips/useAdventure';
import { Checkin } from '@/features/checkin/Checkin';
import { cluster } from './cluster';
import { placeName } from '@/types/adventure';
import { level, progress } from '@/features/gamification/rules';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Action, Field } from '@/components/Controls';
import { Screen } from '@/components/Screen';
import { useColors } from '@/stores/appearance';
import { useTrips } from '@/features/trips/useTrips';
import { usePlaces, type Place, type PlaceRequest } from '@/features/places/usePlaces';

export default function TripMap() {
  const { trip } = useLocalSearchParams<{ trip: string }>();
  const c = useColors();
  const { query } = useTrips();
  if (query.isLoading) return <Screen modal title="여행 지도"><Text style={{ color: c.ink }}>불러오는 중…</Text></Screen>;
  const current = query.data?.find(t => t.id === trip);
  if (!current || !Constants.expoConfig?.extra?.maps?.[Platform.OS] || Constants.appOwnership === 'expo')
    return (
      <Screen modal title="여행 지도">
        <Text style={{ color: c.ink }}>{!current ? '여행 정보를 확인할 수 없어요.'
          : 'Google 지도 키가 포함된 전용 앱 빌드가 필요해요.'}</Text>
        {current && <Action title="Google 지도에서 여행지 열기" onPress={() =>
          Linking.openURL('https://www.google.com/maps/search/?api=1&query=' +
            encodeURIComponent(current.country + ' ' + current.city))} />}
      </Screen>
    );
  return <Explorer key={trip} trip={trip} title={current.name} city={current.country + ' ' + current.city} />;
}

function Explorer({ trip, title, city }: { trip: string; title: string; city: string }) {
  const { google } = useLocalSearchParams<{ google?: string }>();
  const { data } = useAdventure(trip);
  const [span, setSpan] = useState(0.01);
  const next = data?.items.find(i => !i.done);
  const c = useColors();
  const map = useRef<MapView>(null);
  const [location, setLocation] = useState<Location.LocationObjectCoords>();
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  async function locate() {
    setBusy(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) return setNotice('위치 접근이 꺼져 있어요. 기기 설정을 확인하세요.');
      const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setLocation(coords);
      setNotice(coords.accuracy == null || coords.accuracy > 100 ? '현재 위치 오차가 클 수 있어요.' : '');
      map.current?.animateCamera({ center: coords, zoom: 15 });
    } catch {
      setNotice('위치 서비스를 확인한 후 다시 시도하세요.');
    } finally {
      setBusy(false);
    }
  }
  const [results, setResults] = useState<Place[]>([]);
  const [selected, select] = useState('');
  const [center, setCenter] = useState<Place['location']>();
  const [request, setRequest] = useState<PlaceRequest | null>(google ? { id: google } : null);
  const [searchTyping, setSearchTyping] = useState(false);
  const [savedIds, setSavedIds] = useState<string[]>([]);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', padding: 10, gap: 8 }}>
        <Action secondary title="뒤로" onPress={() => router.canGoBack() ? router.back() : router.replace('/')} />
        <Text numberOfLines={1} style={{ color: c.ink, flex: 1, fontWeight: '800' }}>{title}</Text>
        <Action title="내 위치" disabled={busy} onPress={locate} />
      </View>
      {data && <Text style={{ color: c.accent, paddingHorizontal: 14, paddingBottom: 8 }}>
        LV. {level(data.xp).rank} · {progress([...data.items, ...data.quests.map(q => ({ done: q.status === 'COMPLETED' }))]).percent}%
        {next ? '   다음 · ' + placeName(data, next.saved_id) : ''}
      </Text>}
      <MapView provider={PROVIDER_GOOGLE} ref={map} style={{ flex: 1 }}
        onRegionChangeComplete={({ latitude, longitude, latitudeDelta }) => {
          setCenter({ latitude, longitude }); setSpan(latitudeDelta);
        }}
        onPoiClick={event => { setSearchTyping(false); setRequest({ id: event.nativeEvent.placeId }); }}>
        {location && <Marker coordinate={location} title="내 위치" pinColor="blue" />}
        {cluster<Place>(results, span).map(({ group, latitude, longitude }) => {
          const p = group[0]!;
          const saved = data?.places.find(s => s.google_id === p.id);
          const visited = saved && data?.visits.some(v => v.saved_id === saved.id);
          const color = visited ? 'blue' : saved?.favorite ? 'gold' : savedIds.includes(p.id) ? 'purple'
            : selected === p.id ? 'orange' : 'green';
          return group.length > 1 ? <Marker key={'cluster-' + p.id} coordinate={{ latitude, longitude }}
            onPress={() => map.current?.animateToRegion({ latitude, longitude, latitudeDelta: span / 5, longitudeDelta: span / 5 })}>
            <View style={{ backgroundColor: '#125544', padding: 10, borderRadius: 24 }}>
              <Text style={{ color: 'white', fontWeight: '800' }}>{group.length}</Text>
            </View>
          </Marker> : <Marker key={p.id} coordinate={p.location} title={p.displayName.text}
            pinColor={color} onPress={() => select(p.id)} />;
        })}
      </MapView>
      {!!notice && <Text style={{ color: c.ink, padding: 10 }}>{notice}</Text>}
      <Search trip={trip} setResults={setResults} selected={selected} city={city} center={center}
        request={request} setRequest={setRequest} setSavedIds={setSavedIds}
        typing={searchTyping} setTyping={setSearchTyping}
        focus={p => {
          select(p.id);
          if (request && 'center' in request) return;
          const zoom = request && 'text' in request && request.text === city ? 12 : 16;
          map.current?.animateCamera({ center: p.location, zoom });
        }} />
    </SafeAreaView>
  );
}

function Search({ trip, setResults, focus, selected, city, center, request, setRequest, setSavedIds,
  typing, setTyping }: {
  city: string; center?: Place['location']; request: PlaceRequest | null;
  setRequest: (value: PlaceRequest | null) => void; setSavedIds: (ids: string[]) => void;
  typing: boolean; setTyping: (value: boolean) => void;
  trip: string; setResults: (p: Place[]) => void; focus: (p: Place) => void; selected: string;
}) {
  const c = useColors();
  const [text, setText] = useState('');
  const { saved, search, change } = usePlaces(trip, request);
  const state = useAdventure(trip);
  const [input, suggest] = useState('');
  const [session, renew] = useState(() => randomUUID());
  const { height } = useWindowDimensions();
  const [sheet, resize] = useState(0.42);
  const handle = PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 5,
    onPanResponderRelease: (_, g) => resize(g.dy > 0 ? 0.22 : 0.64),
  });
  useEffect(() => {
    const timer = setTimeout(() => suggest(typing ? text.trim() : ''), 650);
    return () => clearTimeout(timer);
  }, [typing, text]);
  const predictions = useQuery({
    queryKey: ['suggest', input, session], gcTime: 0, retry: false, enabled: typing && input.length >= 2,
    queryFn: ({ signal }) => api<{ id: string; label: string }[]>('/places/search', {
      method: 'POST', body: { input, session }, signal,
    }),
  });
  useEffect(() => {
    setSavedIds(saved.data?.map(row => row.places.google_id) ?? []);
  }, [saved.data, setSavedIds]);
  const choose = (value: PlaceRequest) => {
    setTyping(false);
    suggest('');
    setText('text' in value ? value.text : '');
    setRequest(value);
  };
  const focusRef = useRef(focus);
  useEffect(() => { focusRef.current = focus; }, [focus]);
  useEffect(() => {
    setResults(search.data ?? []);
    if (search.data?.[0]) focusRef.current(search.data[0]);
  }, [search.data, setResults]);
  const active = search.data?.find(p => p.id === selected);
  const stored = saved.data?.some(s => s.places.google_id === selected);
  const record = state.data?.places.find(s => s.google_id === selected);
  const reviews = useQuery({
    queryKey: ['place-reviews', active?.id], enabled: false, retry: false, gcTime: 0,
    queryFn: ({ signal }) => api<Place[]>('/places/search', {
      method: 'POST', body: { id: active!.id, fields: 'reviews' }, signal,
    }),
  });
  return (
    <View style={{ height: height * sheet, backgroundColor: c.bg }}>
    <View {...handle.panHandlers} style={{ alignItems: 'center', padding: 12 }}>
      <View style={{ backgroundColor: c.muted, height: 5, width: 52, borderRadius: 4 }} />
    </View>
    <ScrollView keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets contentContainerStyle={{ padding: 16, gap: 10 }}>
      <Field label="Google Maps · 장소 또는 주소 검색" maxLength={100} value={text}
        returnKeyType="search" onSubmitEditing={() => text.trim().length >= 2 && choose({ text: text.trim() })}
        onChangeText={value => {
          setText(value);
          setTyping(true);
          suggest('');
        }} />
      {typing && predictions.data?.map(p => <Action secondary key={p.id} title={p.label}
        onPress={() => { choose({ id: p.id, session }); renew(randomUUID()); }} />)}
      {typing && text.trim().length >= 2 && <Action title="전체 검색" onPress={() => choose({ text: text.trim() })} />}
      <ScrollView horizontal keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8 }}>
        <Action secondary title={city + ' 찾기'} onPress={() => choose({ text: city })} />
        {([['restaurant', '음식점'], ['store', '상점'], ['tourist_attraction', '관광지']] as const)
          .map(([category, label]) => <Action key={category} secondary disabled={!center}
            title={label} onPress={() => center && choose({ center, category })} />)}
      </ScrollView>
      <Text style={{ color: c.muted }}>주변 검색 1km · 보라색 저장 · 금색 즐겨찾기 · 파란색 방문</Text>
      {state.data?.places.filter(p => p.favorite).map(p => <Action key={p.id} secondary
        title={'★ ' + placeName(state.data!, p.id)} onPress={() => choose({ id: p.google_id })} />)}
      {search.isFetching && <Text style={{ color: c.muted }}>검색 중…</Text>}
      {search.data?.length === 0 && <Text style={{ color: c.muted }}>검색 결과가 없어요.</Text>}
      {(search.isError || saved.isError || change.isError || predictions.isError) &&
        <Text style={{ color: c.ink }}>장소 요청에 실패했어요. 연결과 사용 한도를 확인하세요.</Text>}
      {active && <>
        <Text style={{ color: c.muted }}>Google Maps 제공 장소 정보</Text>
        <Text style={{ color: c.ink, fontWeight: '800' }}>{active.displayName.text}</Text>
        <Text style={{ color: c.muted }}>{active.formattedAddress}</Text>
        {request && 'id' in request ? <>
          {active.rating != null && <Text style={{ color: c.accent }}>
            ★ {active.rating}{active.userRatingCount != null ? ` · 평가 ${active.userRatingCount.toLocaleString('ko-KR')}개` : ''}
          </Text>}
          {active.photos?.map(photo => <PlacePhoto key={photo.name} photo={photo} />)}
          <Action secondary title={reviews.isFetching ? '由щ럭 遺덈윭?ㅻ뒗 以묅?'
            : reviews.isError ? '由щ럭 ?ㅼ떆 遺덈윭?ㅻ린' : '由щ럭 蹂닿린'}
            disabled={reviews.isFetching} onPress={() => reviews.refetch()} />
          {reviews.data?.[0]?.reviews?.map((review, index) => <View key={review.googleMapsUri ?? index}
            style={{ padding: 12, borderRadius: 12, backgroundColor: c.surface, gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              {!!review.authorAttribution?.photoUri && <Image source={{ uri: review.authorAttribution.photoUri }}
                style={{ width: 32, height: 32, borderRadius: 16 }} />}
              <Text style={{ color: c.ink, fontWeight: '700' }}
                onPress={() => review.authorAttribution?.uri?.startsWith('https://') &&
                  Linking.openURL(review.authorAttribution.uri)}>
                {review.authorAttribution?.displayName ?? 'Google Maps 사용자'}
                {review.rating != null ? ` · ★ ${review.rating}` : ''}
              </Text>
            </View>
            {!!review.relativePublishTimeDescription && <Text style={{ color: c.muted }}>
              {review.relativePublishTimeDescription}
            </Text>}
            {!!review.text?.text && <Text style={{ color: c.ink }}>{review.text.text}</Text>}
            {!!review.googleMapsUri && <Text style={{ color: c.accent }}
              onPress={() => review.googleMapsUri?.startsWith('https://') && Linking.openURL(review.googleMapsUri)}>
              Google Maps에서 리뷰 보기
            </Text>}
          </View>)}
          <Text style={{ color: c.muted }}>{active.regularOpeningHours?.weekdayDescriptions?.join('\n')}</Text>
        </> : <Action secondary title="상세 정보" onPress={() => choose({ id: active.id })} />}
        {record && <Checkin key={record.id} state={state} saved={record} destination={active.location} />}
        <Action title={stored ? '저장 취소' : '여행에 저장'} disabled={!saved.data || change.isPending ||
          !!state.data?.visits.some(v => v.saved_id === record?.id) || !!state.data?.items.some(i => i.saved_id === record?.id)}
          onPress={() => change.mutate(active.id)} />
        <Action secondary title="Google 지도 길찾기" onPress={() => Linking.openURL(
          'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(active.displayName.text)
          + '&destination_place_id=' + encodeURIComponent(active.id))} />
      </>}
      {search.data?.map(p => <View key={p.id}>
        {p.id !== selected && <Action secondary title={p.displayName.text} onPress={() => focus(p)} />}
        {p.attributions?.map(a => <Text key={a.provider} style={{ color: c.muted }}
          onPress={() => a.providerUri?.startsWith('https://') && Linking.openURL(a.providerUri)}>{a.provider}</Text>)}
      </View>)}
      {saved.data?.map((s, i) => <Action key={s.id} secondary title={state.data ? placeName(state.data, s.id) : '저장 장소 ' + (i + 1)}
        onPress={() => choose({ id: s.places.google_id })} />)}
    </ScrollView>
    </View>
  );
}

function PlacePhoto({ photo }: { photo: NonNullable<Place['photos']>[number] }) {
  const c = useColors();
  const image = useQuery({
    queryKey: ['place-photo', photo.name], enabled: false, retry: false, gcTime: 0,
    queryFn: ({ signal }) => api<{ uri: string }>('/places/photo', {
      method: 'POST', body: { name: photo.name }, signal,
    }),
  });
  if (!image.data) return <Action secondary disabled={image.isFetching} title={image.isError ? '사진 다시 요청' : '장소 사진 보기'}
    onPress={() => image.refetch()} />;
  return <>
    <Image source={{ uri: image.data.uri, cache: 'reload' }} style={{ width: '100%', aspectRatio: 1.6 }} />
    {photo.authorAttributions?.map(a => <Text key={a.displayName} style={{ color: c.ink }}
      onPress={() => a.uri?.startsWith('https://') && Linking.openURL(a.uri)}>{a.displayName}</Text>)}
    {!!photo.googleMapsUri && <Text style={{ color: c.accent }}
      onPress={() => photo.googleMapsUri?.startsWith('https://') && Linking.openURL(photo.googleMapsUri)}>
      Google Maps에서 사진 보기
    </Text>}
  </>;
}
