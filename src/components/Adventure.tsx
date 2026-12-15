import { router } from 'expo-router';
import { Text, View } from 'react-native';
import type { ReactNode } from 'react';
import { useColors } from '@/stores/appearance';
import type { Adventure, Ready } from '@/features/trips/useAdventure';
import { Action } from './Controls';
import { Screen } from './Screen';
import type { tabs } from '@/constants/navigation';

export function Copy({ children, title, gold }: { children: ReactNode; title?: boolean; gold?: boolean }) {
  const c = useColors();
  return <Text style={{ color: gold ? c.accent : title ? c.ink : c.muted,
    fontWeight: title || gold ? '700' : '400', fontSize: title ? 20 : 15, lineHeight: title ? 28 : 22 }}>
    {children}</Text>;
}
export function Card({ children }: { children: ReactNode }) {
  const c = useColors();
  return <View style={{ backgroundColor: c.surface, borderRadius: 20, padding: 18, gap: 12,
    borderColor: c.line, borderWidth: 1 }}>{children}</View>;
}
export function Row({ children }: { children: ReactNode }) {
  return <View style={{ gap: 8, flexDirection: 'row', flexWrap: 'wrap' }}>{children}</View>;
}
export function Board({ tab, state, children }: {
  tab: (typeof tabs)[number]; state: Adventure; children: (state: Ready) => ReactNode;
}) {
  const { trip, data, query } = state;
  return (
    <Screen title={tab[1]}>
      {!trip ? <Card>
        <Copy title>먼저 여행을 선택하세요</Copy>
        <Copy>탐험에서 여행을 만들거나 초대 코드로 참여할 수 있어요.</Copy>
        <Action title="탐험으로" onPress={() => router.navigate('/')} />
      </Card> : <>
        <Action secondary title={trip.name + '  ·  여행 전환'} onPress={() => router.navigate('/')} />
        {query.isError && <Action secondary title="동기화 실패 · 다시 시도" onPress={() => query.refetch()} />}
        {data ? <View key={trip.id} style={{ gap: 16 }}>{children({ ...state, data, trip })}</View>
          : query.isLoading && <Copy>여행을 불러오는 중…</Copy>}
      </>}
    </Screen>
  );
}
