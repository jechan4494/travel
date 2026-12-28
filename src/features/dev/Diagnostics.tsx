import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { useAdventure } from '@/features/trips/useAdventure';
import { useTutorialBook } from '@/features/tutorial/store';
import { Btn } from '@/features/world/ui';
import { api, configured } from '@/services/api';
import { locationPermission } from '@/services/geo';
import { pending } from '@/services/offline';
import { useConnection } from '@/stores/connection';
import { useSync } from '@/stores/sync';
import { color, radius, spacing, type } from '@/theme/tokens';
import { ago, bookLines, channelLine } from './lines';

/** What is connected, what came last and what failed. No names, positions, tokens or addresses: safe to show and to photograph. */
export function Diagnostics() {
  const state = useAdventure(), sync = useSync(), link = useConnection(), me = state.id ?? '', book = useTutorialBook(me);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  const permission = useQuery({ queryKey: ['dev-permission'], queryFn: locationPermission, refetchInterval: 5000 });
  const health = useQuery({ queryKey: ['dev-health'], enabled: configured && !!me, retry: false, refetchInterval: 15000,
    queryFn: async () => { const at = Date.now(); await api('/trips'); return Date.now() - at; } });
  const trip = state.trip?.id, waiting = trip && me ? pending(me + '-' + trip) : [];
  return <Screen title="진단" modal>
    <Text style={{ color: color.muted, ...type.caption }}>개발 빌드에서만 열려요. 이름, 위치, 토큰은 보여 주지 않아요.</Text>
    <Group title="연결" rows={[
      ['인터넷', link.offline ? '끊김' : '연결됨', !link.offline],
      ['API 서버', !configured ? '주소 없음' : health.isError ? '실패' : health.data != null ? `응답 ${health.data}ms` : '확인 중', !health.isError && configured],
      ['API 상태', link.server, link.server === 'ok'],
      ...(['trip', 'live', 'inbox'] as const).map(c => channelLine(c, sync.channels[c])),
    ]} />
    <Group title="여행" rows={[
      ['여행 ID', trip ?? '없음'],
      ['멤버', state.data ? state.data.members.length + '명' : '—'],
      ['마지막 동기화', ago(sync.synced, now)],
      ['마지막 변경 알림', ago(sync.pushed && sync.pushed.trip === trip ? sync.pushed.at : 0, now)],
      ['오프라인 대기열', waiting.length ? waiting.map(c => c.operation).join(', ') : '비어 있음', !waiting.length],
    ]} />
    <Group title="위치" rows={[
      ['권한', permission.data ?? '확인 중'],
      ['정확도', sync.accuracy == null ? '—' : `±${Math.round(sync.accuracy)}m`],
      ['내 위치 보냄', ago(sync.sent, now)],
      ['메이트 위치 받음', ago(sync.heard, now)],
    ]} />
    <Group title="앱 사용법" rows={bookLines(book)} />
    <Group title={`실패한 요청 ${sync.failures.length}`} rows={sync.failures.length
      ? sync.failures.map(f => [`${f.method} ${f.path}`, `${f.status || '연결 실패'} · ${ago(f.at, now)}`, false] as const) : [['없음', '']]} />
    {sync.failures.length > 0 && <Btn small tone="plain" label="실패 기록 지우기" onPress={() => useSync.setState({ failures: [] })} />}
  </Screen>;
}

function Group({ title, rows }: { title: string; rows: readonly (readonly [string, string, boolean?])[] }) {
  return <View style={{ backgroundColor: color.surface, borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm }}>
    <Text accessibilityRole="header" style={{ color: color.text, ...type.heading }}>{title}</Text>
    {rows.map(([name, value, good], i) => <View key={name + i} style={{ flexDirection: 'row', gap: spacing.md }}>
      <Text style={{ flex: 1, color: color.muted, ...type.caption }}>{name}</Text>
      <Text selectable style={{ flexShrink: 1, textAlign: 'right', ...type.caption, fontWeight: '700', color: good === false ? color.accentInk : color.text }}>{value}</Text>
    </View>)}
  </View>;
}
