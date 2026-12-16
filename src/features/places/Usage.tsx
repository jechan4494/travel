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
  autocomplete_requests: '?ë™ ?„ì„± ?”ì²­',
  text_search_pro: '?ìŠ¤??ê²€??Pro',
  nearby_search_pro: 'ì£¼ë? ê²€??Pro',
  place_details_enterprise: '?¥ì†Œ ?ì„¸ Enterprise',
  place_details_enterprise_atmosphere: '?¥ì†Œ ?ì„¸ Enterprise + Atmosphere',
  place_details_photos: '?¥ì†Œ ?¬ì§„',
};

export function PlacesUsage() {
  const c = useColors();
  const query = useQuery({
    queryKey: ['places-usage'], enabled: configured, retry: false, staleTime: 0, gcTime: 0,
    queryFn: ({ signal }) => api<Usage>('/places/usage', { signal }),
  });
  return <Card>
    <Copy title>Google Places API ?¬ìš©??/Copy>
    <Copy>?œë„ ì§‘ê³„??UTC ê¸°ì??…ë‹ˆ?? ?ˆìƒ ë¹„ìš©?€ ???ì²´ ê³„ì‚°?´ë©° Google ì²?µ¬ ?´ì—­ê³??¤ë? ???ˆìŠµ?ˆë‹¤.</Copy>
    {query.data && <View style={{ gap: 4, paddingVertical: 6 }}>
      <Text style={{ color: c.ink }}>???¼ì¼ ?”ì²­ {query.data.userDailyUsed}/{query.data.limits.userDailyLimit}</Text>
      <Text style={{ color: c.ink }}>?œë¹„???¼ì¼ ?”ì²­ {query.data.globalDailyUsed}/{query.data.limits.globalDailyLimit}</Text>
      <Text style={{ color: c.ink }}>?œë¹„???”ê°„ ?”ì²­ {query.data.globalMonthlyUsed}/{query.data.limits.globalMonthlyLimit}</Text>
    </View>}
    {query.data && Object.entries(query.data.skus).map(([sku, count]) => <View
      key={sku} style={{ gap: 3, paddingVertical: 5 }}>
      <Text style={{ color: c.ink, fontWeight: '700' }}>{labels[sku] ?? sku}</Text>
      <Text style={{ color: c.muted }}>?¤ëŠ˜ {count.dailyUsed}??Â· ?´ë²ˆ ??{count.monthlyUsed}/{count.monthlyLimit}??Â· ë¬´ë£Œ ê¸°ì? {count.freeLimit}??/Text>
      <Text style={{ color: c.muted }}>???ˆìƒ ë¹„ìš© ${count.estimatedMonthlyCostUsd.toFixed(4)} USD</Text>
      {!!count.warnings.length && <Text accessibilityRole="alert" style={{ color: c.accent }}>
        ë¬´ë£Œ ?¬ìš©??{count.warnings[count.warnings.length - 1]}% ?„ë‹¬
      </Text>}
    </View>)}
    {query.isError && <Copy>?¬ìš©?‰ì„ ë¶ˆëŸ¬?¤ì? ëª»í–ˆ?´ìš”. ë¡œê·¸?¸ê³¼ ?œë²„ ?°ê²°???•ì¸??ì£¼ì„¸??</Copy>}
    <Action secondary title={query.isFetching ? '?ˆë¡œê³ ì¹¨ ì¤? : '?¬ìš©???ˆë¡œê³ ì¹¨'}
      disabled={!configured || query.isFetching} onPress={() => { void query.refetch(); }} />
  </Card>;
}
