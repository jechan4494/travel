import { useEffect, useState } from 'react';
import { confirmAction, notify } from '@/lib/dialog';
import { ApiError } from '@/services/api';
import { Input, Item, P } from '@/features/world/ui';
import { findCities, useTravelerActions, type City } from './api';

/** Choosing the city I live in: by name only, never an address or my position. */
export function HomePicker({ onDone }: { onDone?: () => void }) {
  const { setHome } = useTravelerActions();
  const [text, setText] = useState('');
  const [found, setFound] = useState<{ q: string; cities: City[] | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const q = text.trim();
  useEffect(() => {
    if (!q) return;
    const stop = new AbortController();
    const timer = setTimeout(() => void findCities(q, stop.signal).then(cities => setFound({ q, cities })).catch(() => { if (!stop.signal.aborted) setFound({ q, cities: null }); }), 300);
    return () => { clearTimeout(timer); stop.abort(); };
  }, [q]);
  const choose = (city: City) => confirmAction(`${city.name}에 살고 있나요?`, '90일 동안 바꿀 수 없고, 아직 시작하지 않은 원정부터 적용돼요.', () => {
    setBusy(true);
    setHome(city.id).then(() => { setText(''); onDone?.(); }).catch((error: unknown) => notify('저장하지 못했어요', error instanceof ApiError ? error.message : '연결을 확인하고 다시 시도해 주세요.'))
      .finally(() => setBusy(false));
  }, '저장');
  return <>
    <Input label="도시 이름" value={text} maxLength={60} placeholder="예: 서울, 수원, Tokyo" onChangeText={setText} />
    {!!q && found?.q === q && (!found.cities ? <P soft>도시를 불러오지 못했어요. 연결을 확인하고 다시 입력해 주세요.</P>
      : found.cities.length ? found.cities.map(c => <Item key={c.id} icon="pin" title={c.name} hint={c.country} onPress={() => { if (!busy) choose(c); }} />)
        : <P soft>찾지 못했어요. 가까운 큰 도시로 찾아 보세요.</P>)}
    <P soft>집 주소는 묻지 않고, 일행에게도 보이지 않아요. 도시 자료: GeoNames (CC BY 4.0)</P>
  </>;
}
