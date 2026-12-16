import { Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Action } from '@/components/Controls';
import { Card, Copy } from '@/components/Adventure';
import { api, configured } from '@/services/api';
import { useColors } from '@/stores/appearance';

type Usage = {
  timezone: string; day: string; month: string;
  userDailyUsed: number; globalDailyUsed: number; globalMonthlyUsed: number;
  limits: { userDailyLimit: number; globalDailyLimit: number; globalMonthlyLimit: number };
  skus: Record<string, {
    freeLimit: number; monthlyLimit: number; usdPer1000: number;
    dailyUsed: number; monthlyUsed: number; freeUsePercent: number;
    appLimitUsePercent: number; warnings: number[]; estimatedMonthlyCostUsd: number;
  }>;
};

const labels: Record<string, string> = {
  autocomplete_requests: '자동 완성 요청',
  text_search_pro: '텍스트 검색 Pro',
  nearby_search_pro: '주변 검색 Pro',
  place_details_enterprise: '장소 상세 Enterprise',
  place_details_enterprise_atmosphere: '장소 상세 Enterprise + Atmosphere',
  place_details_photos: '장소 사진',
};

export function PlacesUsage() {
  const c = useColors();
  const query = useQuery({
    queryKey: ['places-usage'], enabled: configured, retry: false, staleTime: 0, gcTime: 0,
    queryFn: ({ signal }) => api<Usage>('/places/usage', { signal }),
  });
  return <Card>
    <Copy title>Google Places API 사용량</Copy>
    <Copy>한도 집계는 UTC 기준입니다. 예상 비용은 앱 자체 계산이며 Google 청구 내역과 다를 수 있습니다.</Copy>
    {query.data && <View style={{ gap: 4, paddingVertical: 6 }}>
      <Text style={{ color: c.ink }}>내 일일 요청 {query.data.userDailyUsed}/{query.data.limits.userDailyLimit}</Text>
      <Text style={{ color: c.ink }}>서비스 일일 요청 {query.data.globalDailyUsed}/{query.data.limits.globalDailyLimit}</Text>
      <Text style={{ color: c.ink }}>서비스 월간 요청 {query.data.globalMonthlyUsed}/{query.data.limits.globalMonthlyLimit}</Text>
    </View>}
    {Object.entries(query.data?.skus ?? {}).map(([sku, count]) => <View key={sku} style={{ gap: 3, paddingVertical: 5 }}>
      <Text style={{ color: c.ink, fontWeight: '700' }}>{labels[sku] ?? sku}</Text>
      <Text style={{ color: c.muted }}>오늘 {count.dailyUsed}회, 이번 달 {count.monthlyUsed}/{count.monthlyLimit}회</Text>
      <Text style={{ color: c.muted }}>무료 사용량 {count.freeUsePercent}% (한도 {count.freeLimit})</Text>
      <Text style={{ color: c.muted }}>예상 비용 ${count.estimatedMonthlyCostUsd.toFixed(4)} USD</Text>
      {!!count.warnings.length && <Text accessibilityRole="alert" style={{ color: c.accent }}>
        무료 사용량 {count.warnings[count.warnings.length - 1]}% 도달
      </Text>}
    </View>)}
    {query.isError && <Copy>사용량을 불러오지 못했습니다. 연결을 확인하고 다시 시도해 주세요.</Copy>}
    <Action secondary title={query.isFetching ? '새로고침 중...' : '사용량 새로고침'}
      disabled={!configured || query.isFetching} onPress={() => { void query.refetch(); }} />
  </Card>;
}
