import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Text } from '@/components/Text';
import { confirmAction, notify } from '@/lib/dialog';
import { router, useLocalSearchParams } from 'expo-router';
import { Screen } from '@/components/Screen';
import { Action, Field } from '@/components/Controls';
import { CalendarPicker } from '../../components/CalendarPicker';
import { useColors } from '@/stores/appearance';
import { begin, startsWithTrip } from '@/features/tutorial/engine';
import { basics } from '@/features/tutorial/guides';
import { openGuide, tutorialBook } from '@/features/tutorial/store';
import { useTrips } from './useTrips';
import { useToast } from '@/features/world/game';
import { useTraveler } from '@/features/traveler/api';
import { ForecastCard } from '@/features/traveler/ForecastCard';
import { localDate, phaseOf, validate, type Draft, type Trip, type TripRelation } from './model';
import { Face } from '@/features/social/Friends';
import { socialProblem, useFriends, useProfile, useSocial } from '@/features/social/api';

/** Name ideas for a trip to `city`, by who it is with. */
const nameIdeas = (city: string, relation: TripRelation | null) => {
  const place = city || '첫';
  switch (relation) {
    case 'couple': return [`${place} 데이트`, `우리의 ${city || '첫 여행'}`, `${city} 기념일 여행`.trim()];
    case 'family': return [`가족과 ${place} 여행`, `${city} 효도 여행`.trim(), `우리 가족 ${city || '나들이'}`];
    case 'solo': return [`혼자 떠나는 ${city || '여행'}`, `${city} 자유 여행`.trim()];
    default: return [`${place} 원정대`, `함께 가는 ${city || '여행'}`, `${city} 먹방 투어`.trim()];
  }
};
const relationOptions: { id: TripRelation; label: string }[] = [
  { id: 'couple', label: '연인' }, { id: 'friends', label: '친구' }, { id: 'family', label: '가족' },
  { id: 'solo', label: '혼자' }, { id: 'other', label: '기타' },
];
const destinations = [
  { country: '일본', cities: [
    { name: '도쿄', timezone: 'Asia/Tokyo' }, { name: '오사카', timezone: 'Asia/Tokyo' },
    { name: '교토', timezone: 'Asia/Tokyo' }, { name: '후쿠오카', timezone: 'Asia/Tokyo' },
    { name: '삿포로', timezone: 'Asia/Tokyo' },
  ] },
  { country: '대만', cities: [
    { name: '타이베이', timezone: 'Asia/Taipei' }, { name: '타이중', timezone: 'Asia/Taipei' },
    { name: '가오슝', timezone: 'Asia/Taipei' },
  ] },
  { country: '태국', cities: [
    { name: '방콕', timezone: 'Asia/Bangkok' }, { name: '치앙마이', timezone: 'Asia/Bangkok' },
    { name: '푸껫', timezone: 'Asia/Bangkok' },
  ] },
  { country: '베트남', cities: [
    { name: '하노이', timezone: 'Asia/Ho_Chi_Minh' }, { name: '다낭', timezone: 'Asia/Ho_Chi_Minh' },
    { name: '호찌민', timezone: 'Asia/Ho_Chi_Minh' },
  ] },
  { country: '싱가포르', cities: [{ name: '싱가포르', timezone: 'Asia/Singapore' }] },
  { country: '대한민국', cities: [
    { name: '서울', timezone: 'Asia/Seoul' }, { name: '부산', timezone: 'Asia/Seoul' },
    { name: '제주', timezone: 'Asia/Seoul' }, { name: '경주', timezone: 'Asia/Seoul' },
  ] },
  { country: '미국', cities: [
    { name: '뉴욕', timezone: 'America/New_York' }, { name: '로스앤젤레스', timezone: 'America/Los_Angeles' },
    { name: '샌프란시스코', timezone: 'America/Los_Angeles' }, { name: '호놀룰루', timezone: 'Pacific/Honolulu' },
  ] },
  { country: '프랑스', cities: [
    { name: '파리', timezone: 'Europe/Paris' }, { name: '니스', timezone: 'Europe/Paris' },
  ] },
  { country: '이탈리아', cities: [
    { name: '로마', timezone: 'Europe/Rome' }, { name: '밀라노', timezone: 'Europe/Rome' },
    { name: '피렌체', timezone: 'Europe/Rome' },
  ] },
  { country: '영국', cities: [{ name: '런던', timezone: 'Europe/London' }] },
  { country: '스페인', cities: [
    { name: '바르셀로나', timezone: 'Europe/Madrid' }, { name: '마드리드', timezone: 'Europe/Madrid' },
  ] },
  { country: '호주', cities: [
    { name: '시드니', timezone: 'Australia/Sydney' }, { name: '멜버른', timezone: 'Australia/Melbourne' },
  ] },
];

function deviceTimezone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

function dateLabel(value: string) {
  const [, month, day] = value.split('-');
  return `${Number(month)}월 ${Number(day)}일`;
}

export default function Editor() {
  const { trip } = useLocalSearchParams<{ trip?: string; with?: string }>();
  const { id, query } = useTrips();
  const current = query.data?.find(t => t.id === trip);
  const c = useColors();
  if (!id || (trip && current?.owner_id !== id)) return <Screen modal title={trip ? '여행 편집' : '새 여행'}>
    <Text style={{ color: c.ink }}>{query.isLoading ? '불러오는 중…' : '편집할 수 없는 여행입니다.'}</Text></Screen>;
  return <Form current={current} key={trip ?? 'new'} />;
}

function Form({ current }: { current?: Trip }) {
  const params = useLocalSearchParams<{ with?: string }>();
  const profile = useProfile();
  const friends = useFriends();
  const social = useSocial();
  const knownCountry = destinations.find(item => item.country === current?.country);
  const defaultRelation: TripRelation | null = current?.relation ?? profile.data?.travel_style ?? null;
  const [draft, setDraft] = useState<Draft>({
    name: current?.name ?? '', country: current?.country ?? '', city: current?.city ?? '',
    start_date: current?.start_date ?? '', end_date: current?.end_date ?? '',
    timezone: current?.timezone ?? deviceTimezone(), relation: current?.relation, description: current?.description ?? '',
  });
  const relation = draft.relation === undefined ? defaultRelation : draft.relation;
  // Friends to invite when the trip is created (the friend list's "함께 여행하기" preselects one).
  const [people, setPeople] = useState<string[]>(() => params.with ? [params.with] : []);
  const [customCountry, setCustomCountry] = useState(Boolean(current?.country && !knownCountry));
  const [customCity, setCustomCity] = useState(Boolean(current?.city &&
    !knownCountry?.cities.some(item => item.name === current.city)));
  const [calendar, setCalendar] = useState(false);
  const [error, setError] = useState('');
  const c = useColors();
  const { id, save, query } = useTrips();
  const toast = useToast(s => s.show);
  const known = !!useTraveler().data;
  const countryOptions = destinations.map(item => item.country);
  const cityOptions = destinations.find(item => item.country === draft.country)?.cities ?? [];
  const today = localDate();
  // The server keeps the destination and dates of a trip that has ended (202701010001).
  const phase = current ? phaseOf(current) : null;
  const ended = phase === 'COMPLETED' || phase === 'CANCELLED';

  function chooseCountry(country: string) {
    const destination = destinations.find(item => item.country === country);
    const firstCity = destination?.cities[0];
    setCustomCountry(country === '직접 입력');
    setCustomCity(country === '직접 입력');
    setDraft(old => ({ ...old, country: country === '직접 입력' ? '' : country,
      city: firstCity?.name ?? '', timezone: firstCity?.timezone ?? deviceTimezone() }));
  }

  function chooseCity(city: string) {
    const destination = cityOptions.find(item => item.name === city);
    setCustomCity(city === '직접 입력');
    setDraft(old => ({ ...old, city: city === '직접 입력' ? '' : city,
      timezone: destination?.timezone ?? deviceTimezone() }));
  }

  function write(remove: boolean) {
    const city = draft.city.trim();
    const clean: Draft = { ...draft, name: draft.name.trim() || (city ? `우리의 ${city}` : ''), country: draft.country.trim(), city,
      ...(relation ? { relation } : {}), description: draft.description?.trim() || null };
    // Older servers do not know these fields: leave them out when empty.
    if (!clean.description) delete clean.description;
    const problem = !remove && validate(clean, today, current?.start_date);
    if (problem) return setError(problem);
    setError('');
    const tripsBefore = query.data;
    void save.mutateAsync({ draft: remove ? null : clean, current })
      .then(async created => {
        if (created && people.length) {
          try {
            const { invited } = await social.invite(created.id, people);
            toast(`친구 ${invited}명에게 초대를 보냈어요. 수락하면 같은 지도에 나타나요`);
          } catch (reason) { notify('초대를 보내지 못했어요', socialProblem(reason) + ' 여행 일정 탭에서 다시 초대할 수 있어요.'); }
        }
        // Straight to the new trip's map, where the card at the bottom leads through the rest: 묵을곳, places, quests, mates.
        if (created) {
          // The very first trip: the tutorial leads through all of it instead.
          const learn = !!id && !!tripsBefore && startsWithTrip(tutorialBook(id), basics.id, tripsBefore, id);
          if (learn) openGuide(id, basics.id, begin(basics, created.id));
          // First what this trip is as an expedition. A server without them goes straight to the map.
          if (known) router.replace({ pathname: '/expedition', params: { trip: created.id, ...(learn ? { learn: '1' } : {}) } });
          else router.dismissTo({ pathname: '/', params: { tab: 'map', at: String(Date.now()) } });
          return;
        }
        if (router.canGoBack()) router.back(); else router.replace('/');
      })
      .catch((reason: unknown) => setError(reason instanceof Error && reason.message === 'HTTP 409'
        ? '여행이 변경됐거나 새 기간을 벗어나는 일정·퀘스트가 있어요. 목록을 다시 확인하세요.'
        : reason instanceof Error && reason.message
          ? `${reason.message} 저장된 내용이 있는지 목록에서 확인한 뒤 다시 시도해 주세요.`
          : '저장하지 못했어요. 연결을 확인하고 최신 목록에서 다시 열어 주세요.'));
  }

  const nights = draft.start_date && draft.end_date ? Math.round((Date.parse(draft.end_date) - Date.parse(draft.start_date)) / 86400_000) : 0;
  const missing = !draft.city.trim() ? '도시를 골라 주세요' : !draft.start_date ? '날짜를 골라 주세요' : '';
  return <Screen modal title={current ? '여행 편집' : '새 여행'} footer={<View style={{ gap: 8 }}>
    {!!error && <Text accessibilityRole="alert" style={{ color: c.accent, fontWeight: '700' }}>{error}</Text>}
    <Action title={save.isPending ? '처리 중…' : missing || (current ? '저장' : '여행 만들기')} disabled={save.isPending || !!missing} onPress={() => write(false)} />
  </View>}>
    {ended ? <View style={{ gap: 4 }}>
      <Text style={{ color: c.ink, fontWeight: '700' }}>{`${draft.country} ${draft.city} · ${dateLabel(draft.start_date)} – ${dateLabel(draft.end_date)}`}</Text>
      <Text style={{ color: c.muted }}>끝난 여행의 목적지와 날짜는 바꿀 수 없어요. 이름과 설명은 고칠 수 있어요.</Text>
      {current?.status !== 'COMPLETED' && phase === 'COMPLETED' && draft.end_date < today &&
        <Action secondary title="아직 여행 중이에요 · 오늘까지 늘리기" onPress={() => setDraft(old => ({ ...old, end_date: today }))} />}
    </View> : <>
    <Text style={{ color: c.ink, fontWeight: '700' }}>어디로 가요?</Text>
    <ChoiceChips options={[...countryOptions, '직접 입력']}
      selected={customCountry ? '직접 입력' : draft.country} onSelect={chooseCountry} />
    {customCountry && <Field label="국가 직접 입력" maxLength={80} value={draft.country}
      onChangeText={value => setDraft(old => ({ ...old, country: value, city: '', timezone: deviceTimezone() }))} />}

    {!customCountry && !!draft.country && <ChoiceChips options={[...cityOptions.map(item => item.name), '직접 입력']}
      selected={customCity ? '직접 입력' : draft.city} onSelect={chooseCity} />}
    {customCity && <Field label="도시 직접 입력" maxLength={80} value={draft.city}
      onChangeText={value => setDraft(old => ({ ...old, city: value, timezone: deviceTimezone() }))} />}

    <Text style={{ color: c.ink, fontWeight: '700' }}>언제 가요?</Text>
    <Action secondary title={!draft.start_date ? '날짜 고르기' : `${dateLabel(draft.start_date)} – ${dateLabel(draft.end_date)} · ${nights ? `${nights}박 ${nights + 1}일` : '당일치기'}`}
      onPress={() => setCalendar(true)} />
    {calendar && <CalendarPicker start={draft.start_date} end={draft.end_date} minimum={current && current.start_date < today ? current.start_date : today}
      onSelect={(start_date, end_date) => setDraft(old => ({ ...old, start_date, end_date }))} onClose={() => setCalendar(false)} />}
    </>}

    <Field label="여행 이름" maxLength={80} value={draft.name}
      placeholder={draft.city ? `비워 두면 '우리의 ${draft.city}'` : '예: 우리의 첫 오사카'}
      onChangeText={value => setDraft(old => ({ ...old, name: value }))} />
    <ChoiceChips options={nameIdeas(draft.city, relation)} selected={draft.name}
      onSelect={value => setDraft(old => ({ ...old, name: value }))} />

    <Text style={{ color: c.ink, fontWeight: '700' }}>누구와 가요?</Text>
    <ChoiceChips options={relationOptions.map(r => r.label)} selected={relationOptions.find(r => r.id === relation)?.label ?? ''}
      onSelect={label => setDraft(old => ({ ...old, relation: relationOptions.find(r => r.label === label)?.id ?? null }))} />

    {!current && <ForecastCard draft={{ ...draft, relation }} />}

    {!current && (friends.data?.length ?? 0) > 0 && <>
      <Text style={{ color: c.ink, fontWeight: '700' }}>함께 갈 친구 ({people.length}명 선택)</Text>
      <Text style={{ color: c.muted }}>여행을 만들면 고른 친구에게 초대 알림이 가요. 몇 명이든 함께할 수 있어요.</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {friends.data!.map(f => {
          const on = people.includes(f.card.user_id);
          return <Pressable key={f.card.user_id} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
            accessibilityLabel={f.card.nickname}
            onPress={() => setPeople(old => on ? old.filter(x => x !== f.card.user_id) : [...old, f.card.user_id])}
            style={{ alignItems: 'center', gap: 4, padding: 6, width: 76, borderRadius: 14, borderWidth: on ? 2.5 : 1,
              borderColor: on ? c.action : c.line, backgroundColor: c.surface }}>
            <Face person={f.card} size={44} />
            <Text numberOfLines={1} style={{ color: c.ink, fontSize: 12, fontWeight: '700' }}>{f.card.nickname}</Text>
          </Pressable>;
        })}
      </View>
    </>}
    <Field label="여행 설명 (선택)" maxLength={500} value={draft.description ?? ''} multiline
      placeholder="예: 먹방 위주! 하루 2만 보 걷기 도전"
      onChangeText={value => setDraft(old => ({ ...old, description: value }))} />
    {current && <Action title="여행 삭제" secondary disabled={save.isPending}
      onPress={() => confirmAction('여행을 삭제할까요?', '관련 기록도 삭제되며 되돌릴 수 없어요.', () => write(true), '삭제')} />}
  </Screen>;
}

function ChoiceChips({ options, selected, onSelect }: {
  options: string[]; selected: string; onSelect: (value: string) => void;
}) {
  const c = useColors();
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled">
    <View style={{ flexDirection: 'row', gap: 8, paddingVertical: 2 }}>
      {options.map(option => {
        const active = option === selected;
        return <Pressable key={option} accessibilityRole="button" accessibilityState={{ selected: active }}
          onPress={() => onSelect(option)} style={{ borderRadius: 18, minHeight: 44, justifyContent: 'center', paddingHorizontal: 16,
            backgroundColor: active ? c.action : c.surface, borderWidth: 1, borderColor: active ? c.action : c.line }}>
          <Text style={{ color: active ? c.onAction : c.ink, fontWeight: '600' }}>{option}</Text>
        </Pressable>;
      })}
    </View>
  </ScrollView>;
}
