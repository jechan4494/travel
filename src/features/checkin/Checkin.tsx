import { useEffect, useState } from 'react';
import { Alert } from 'react-native';
import * as Location from 'expo-location';
import { Action, Field } from '@/components/Controls';
import { Copy, Row } from '@/components/Adventure';
import type { Adventure } from '@/features/trips/useAdventure';
import type { Saved } from '@/types/adventure';
import type { Place } from '@/features/places/usePlaces';
import { PhotoButton } from '@/features/collection/Photos';
import { canVisit, distance } from './distance';

export function Checkin({ state, saved, destination }: {
  state: Adventure; saved: Saved; destination: Place['location'];
}) {
  const [label, name] = useState(saved.label ?? '');
  const [memo, note] = useState('');
  const [reading, set] = useState<Location.LocationObject>();
  const [error, fail] = useState('');
  const [busy, wait] = useState(false);
  useEffect(() => {
    if (!reading) return;
    const timer = setTimeout(() => set(undefined), Math.max(0, reading.timestamp + 30000 - Date.now()));
    return () => clearTimeout(timer);
  }, [reading]);
  const radius = state.data?.radius ?? 100;
  const visited = state.data?.visits.some(v => v.saved_id === saved.id && v.user_id === state.id);
  async function measure() {
    wait(true);
    fail('');
    set(undefined);
    try {
      if (!(await Location.requestForegroundPermissionsAsync()).granted) {
        fail('위치 권한을 허용하거나 수동으로 기록하세요.');
        return;
      }
      set(await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }));
    } catch { fail('현재 위치를 확인하지 못했어요.'); }
    finally { wait(false); }
  }
  const metres = reading && distance(reading.coords, destination);
  const allowed = reading && metres !== undefined && canVisit(metres, reading.coords.accuracy, radius);
  function visit(manual: boolean) {
    if (!manual && (!reading || !allowed || Date.now() - reading.timestamp > 30000)) return;
    void state.act('visit', { saved_id: saved.id, manual, memo });
  }
  return <>
    <Field label="내가 정한 장소 이름" maxLength={80} value={label} onChangeText={name} />
    <Row>
      <Action secondary title="이름 저장" disabled={state.busy} onPress={() =>
        state.act('place', { id: saved.id, label })} />
      <Action secondary title={saved.favorite ? '★ 즐겨찾기 해제' : '☆ 즐겨찾기'} disabled={state.busy}
        onPress={() => state.act('place', { id: saved.id, label, favorite: !saved.favorite })} />
    </Row>
    {visited ? <>
      <Copy gold>✓ 방문 완료</Copy>
      <PhotoButton state={state} saved={saved.id} />
    </> : <>
      <Field label="방문 메모" value={memo} maxLength={2000} onChangeText={note} />
      <Copy>체크인 범위 {radius}m · 위치는 30초 동안만 유효합니다.</Copy>
      {!!error && <Copy>{error}</Copy>}
      {reading && metres !== undefined && <Copy>거리 {Math.round(metres)}m · 정확도 {reading.coords.accuracy == null
        ? '알 수 없음' : '±' + Math.ceil(reading.coords.accuracy) + 'm'}</Copy>}
      <Row>
        <Action secondary title={busy ? '측정 중…' : '거리 측정'} disabled={busy} onPress={measure} />
        <Action title="체크인" disabled={!allowed || state.busy || busy} onPress={() => visit(false)} />
        <Action secondary title="수동 방문" disabled={state.busy} onPress={() =>
          Alert.alert('수동으로 기록할까요?', '위치 확인 없이 방문으로 기록합니다.', [
            { text: '취소' }, { text: '방문 기록', onPress: () => visit(true) },
          ])} />
      </Row>
    </>}
  </>;
}
