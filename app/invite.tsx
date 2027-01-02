import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Failed, Loading } from '@/features/world/ui';
import { Text } from '@/components/Text';
import { Paper } from '@/components/Paper';
import { Screen } from '@/components/Screen';
import { useUser } from '@/features/auth/user';
import { socialProblem, tripCodes, useSocial, type Card, type Invitation, type Preview } from '@/features/social/api';
import { Face } from '@/features/social/Friends';
import { useToast } from '@/features/world/game';
import { holdInvite } from '@/features/trips/invite';
import { notify } from '@/lib/dialog';
import { ApiError, api } from '@/services/api';
import { useSelection } from '@/stores/selection';
import { color, radius, spacing, type } from '@/theme/tokens';

const day = (iso: string) => `${+iso.slice(5, 7)}월 ${+iso.slice(8, 10)}일`;

function TripCard({ trip, inviter }: { trip: Preview; inviter?: Card }) {
  return <View style={{ gap: spacing.md, padding: spacing.lg, borderRadius: radius.xl, backgroundColor: color.accentSoft }}>
    <View style={{ height: 96, borderRadius: radius.lg, backgroundColor: color.secondarySoft, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: 'Jua', fontSize: 28, color: color.secondaryInk }}>{trip.city}</Text>
    </View>
    <Text style={{ color: color.text, ...type.display }}>{trip.name}</Text>
    <Text style={{ color: color.muted, ...type.body }}>{trip.country} {trip.city} · {day(trip.start_date)} – {day(trip.end_date)}</Text>
    {inviter && <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      <Face person={inviter} size={40} /><Text style={{ color: color.text, fontWeight: '800' }}>{inviter.nickname}님이 초대했어요</Text>
    </View>}
    <Text style={{ color: color.muted, ...type.label }}>참여 중 {trip.members.length}명</Text>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
      {trip.members.map(m => <View key={m.user_id} style={{ alignItems: 'center', gap: 2, width: 64 }}>
        <Face person={m} size={44} /><Text numberOfLines={1} style={{ fontSize: 12, color: color.text }}>{m.nickname}</Text>
      </View>)}
    </View>
  </View>;
}

/**
 * Invitation detail: from a friend's invitation (?id=) or a trip code / link (?code=). Shows only what an invited
 * person may see (name, place, dates, who is going), then 참여하기 / 거절하기.
 */
export default function Invite() {
  const { id, code } = useLocalSearchParams<{ id?: string; code?: string }>();
  const user = useUser();
  const social = useSocial();
  const client = useQueryClient();
  const select = useSelection(s => s.select);
  const toast = useToast(s => s.show);
  const [busy, setBusy] = useState(false);
  const invitation = useQuery({ queryKey: ['invitation', id], enabled: !!id && !!user,
    queryFn: () => api<Invitation>('/invitations/' + id) });
  const preview = useQuery({ queryKey: ['code-preview', code], enabled: !!code && !!user, retry: false,
    queryFn: () => tripCodes.preview(code!) });
  if (!user) {
    // Not signed in: keep the code on this device through sign-up and onboarding.
    if (code) holdInvite(code);
    return <Screen modal title="여행 초대">
<Paper>
      <Text style={{ color: color.text, ...type.body }}>초대를 받으려면 먼저 로그인해 주세요. 처음이어도 카카오로 바로 시작할 수 있고, 초대는 이 기기에 보관돼서 바로 이어져요.</Text>
      <Pressable accessibilityRole="button" onPress={() => router.replace('/login')} style={{ height: 52, borderRadius: radius.md,
        backgroundColor: color.primary, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: color.onPrimary, ...type.heading }}>로그인하고 시작하기</Text>
      </Pressable>
</Paper>
    </Screen>;
  }
  const trip = invitation.data?.trip ?? preview.data?.trip;
  const done = (tripId: string, message: string) => {
    select(user, tripId);
    void client.invalidateQueries({ queryKey: ['trips', user] });
    toast(message);
    router.replace('/');
  };
  async function accept() {
    setBusy(true);
    try {
      if (id) {
        const result = await social.answerInvitation(id, true);
        done(result.trip_id, '여행에 참여했어요! 이제 같은 지도에서 함께 준비해요');
      } else if (code) {
        const result = await tripCodes.join(code);
        if (result.joined && result.trip_id) done(result.trip_id, `「${result.name ?? ''}」 여행에 참여했어요!`);
        else if (result.pending) { notify('참여 요청을 보냈어요', '여행장이 승인하면 알림으로 알려 드려요.'); router.replace('/'); }
        else notify('초대 코드를 쓸 수 없어요', '만료됐거나, 사용 횟수가 다 찼거나, 여행장이 코드를 바꿨어요.');
      }
    } catch (error) { notify('참여하지 못했어요', socialProblem(error)); }
    finally { setBusy(false); }
  }
  async function decline() {
    if (!id) { router.back(); return; }
    setBusy(true);
    try { await social.answerInvitation(id, false); router.back(); }
    catch (error) { notify('처리하지 못했어요', socialProblem(error)); }
    finally { setBusy(false); }
  }
  const loading = invitation.isPending && !!id || preview.isPending && !!code;
  // Only the server can say that an invitation is gone; without a connection it may still be good.
  const problem = invitation.error ?? preview.error;
  const gone = problem instanceof ApiError && [403, 404, 409, 410, 422].includes(problem.status);
  const dead = (preview.data && !preview.data.found) || gone
    || (invitation.data && invitation.data.status && invitation.data.status !== 'pending');
  return (
    <Screen modal title="여행 초대">
<Paper>
      {loading && <Loading rows={2} />}
      {!!problem && !gone && <Failed title="초대를 불러오지 못했어요" busy={invitation.isFetching || preview.isFetching}
        onRetry={() => { if (id) void invitation.refetch(); if (code) void preview.refetch(); }} />}
      {dead && <Text style={{ color: color.text, ...type.body }}>
        {invitation.data?.status === 'accepted' ? '이미 참여한 여행이에요.' : '이 초대는 더 이상 쓸 수 없어요. 만료됐거나 취소됐을 수 있어요. 초대한 사람에게 새 초대를 받아 주세요.'}</Text>}
      {trip && !dead && <>
        <TripCard trip={trip} inviter={invitation.data?.inviter} />
        {preview.data?.member ? <Pressable accessibilityRole="button" onPress={() => done(trip.trip_id, '이미 참여 중인 여행이에요')}
          style={{ height: 52, borderRadius: radius.md, backgroundColor: color.secondary, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: color.text, ...type.heading }}>여행 열기</Text>
        </Pressable> : <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => void decline()} style={{ flex: 1, height: 52,
            borderRadius: radius.md, borderWidth: 1, borderColor: color.lineStrong, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: color.text, ...type.heading }}>거절하기</Text>
          </Pressable>
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => void accept()} style={{ flex: 2, height: 52,
            borderRadius: radius.md, backgroundColor: color.primary, alignItems: 'center', justifyContent: 'center', opacity: busy ? 0.5 : 1 }}>
            <Text style={{ color: color.onPrimary, ...type.heading }}>{preview.data?.approval ? '참여 요청하기' : '참여하기'}</Text>
          </Pressable>
        </View>}
        {preview.data?.approval && <Text style={{ color: color.muted, ...type.caption }}>이 여행은 여행장이 승인해야 들어갈 수 있어요.</Text>}
        <Text style={{ color: color.muted, ...type.caption }}>참여해도 내 위치는 바로 공유되지 않아요. 여행이 시작되면 따로 동의를 물어봐요.</Text>
      </>}
</Paper>
    </Screen>
  );
}
