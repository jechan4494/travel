import { useState } from 'react';
import { Alert, Text } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Screen } from '@/components/Screen';
import { Action, Field } from '@/components/Controls';
import { useColors } from '@/stores/appearance';
import { useTrips } from './useTrips';
import { validate, type Draft, type Trip } from './model';

const fields = [
  ['name', '여행 이름'], ['country', '국가'], ['city', '도시'],
  ['start_date', '시작일 · YYYY-MM-DD'], ['end_date', '종료일 · YYYY-MM-DD'],
  ['timezone', '여행지 시간대 · IANA (기본값은 기기 시간대)'],
] as const;

export default function Editor() {
  const { trip } = useLocalSearchParams<{ trip?: string }>();
  const { id, query } = useTrips();
  const current = query.data?.find(t => t.id === trip);
  const c = useColors();
  return (
    <Screen modal title={trip ? '여행 편집' : '새 여행'}>
      {!id || (trip && current?.owner_id !== id)
        ? <Text style={{ color: c.ink }}>{query.isLoading ? '불러오는 중…' : '편집할 수 없는 여행입니다.'}</Text>
        : <Form current={current} key={trip ?? 'new'} />}
    </Screen>
  );
}

function Form({ current }: { current?: Trip }) {
  const [original] = useState(current);
  const [draft, setDraft] = useState<Draft>({
    name: current?.name ?? '', country: current?.country ?? '', city: current?.city ?? '',
    start_date: current?.start_date ?? '', end_date: current?.end_date ?? '',
    timezone: current?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
  const c = useColors();
  const { save } = useTrips();
  const [error, setError] = useState('');
  function write(remove: boolean) {
    const clean = { ...draft };
    for (const [key] of fields) clean[key] = clean[key].trim();
    const problem = !remove && validate(clean);
    if (problem) return setError(problem);
    if (!remove) {
      clean.timezone = new Intl.DateTimeFormat('en', { timeZone: clean.timezone })
        .resolvedOptions().timeZone;
    }
    setError('');
    void save.mutateAsync({ draft: remove ? null : clean, current: original })
      .then(() => router.canGoBack() ? router.back() : router.replace('/'))
      .catch((reason: unknown) => setError(reason instanceof Error && reason.message === 'HTTP 409'
        ? '여행이 변경됐거나 새 기간을 벗어나는 일정·퀘스트가 있어요. 목록을 다시 확인하세요.'
        : '저장하지 못했어요. 연결을 확인하고 최신 목록에서 다시 열어 주세요.'));
  }
  return (
    <>
      {fields.map(([key, label]) => (
        <Field key={key} label={label} maxLength={80} value={draft[key]}
          onChangeText={v => setDraft(old => ({ ...old, [key]: v }))} />
      ))}
      {!!error && <Text accessibilityRole="alert" style={{ color: c.ink }}>{error}</Text>}
      <Action title={save.isPending ? '처리 중…' : '저장'} disabled={save.isPending}
        onPress={() => write(false)} />
      {original && <Action title="여행 삭제" secondary disabled={save.isPending}
        onPress={() => Alert.alert('여행을 삭제할까요?', '관련 기록도 삭제되며 되돌릴 수 없어요.', [
          { text: '취소', style: 'cancel' },
          { text: '삭제', style: 'destructive', onPress: () => write(true) },
        ])} />}
    </>
  );
}
