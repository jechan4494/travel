import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { Failed, Loading } from '@/features/world/ui';
import { Text } from '@/components/Text';
import { Paper } from '@/components/Paper';
import { Screen } from '@/components/Screen';
import { Icon } from '@/components/Icon';
import { useUser } from '@/features/auth/user';
import { kindLabels, noticeText, socialProblem, useNotifications, useSocial, type Notice } from '@/features/social/api';
import { Face } from '@/features/social/Friends';
import { openNotice } from '@/features/social/Watcher';
import { notify } from '@/lib/dialog';
import { useSelection } from '@/stores/selection';
import { color, radius, spacing, type } from '@/theme/tokens';

const when = (iso: string) => {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return '방금';
  if (minutes < 60) return `${minutes}분 전`;
  if (minutes < 1440) return `${Math.round(minutes / 60)}시간 전`;
  return `${Math.round(minutes / 1440)}일 전`;
};

/** Notification center: newest first, unread marked, tap to open, mark all read, delete. */
export default function Notifications() {
  const user = useUser();
  const list = useNotifications();
  const social = useSocial();
  const select = useSelection(s => s.select);
  const unread = list.data?.filter(n => !n.read_at).length ?? 0;
  const run = (task: Promise<unknown>) => void task.catch(error => notify('처리하지 못했어요', socialProblem(error)));
  function open(n: Notice) {
    if (!n.read_at) run(social.read([n.id]));
    if (router.canGoBack()) router.back();
    openNotice(n, user, select);
  }
  return (
    <Screen modal title="알림">
<Paper>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Text style={{ flex: 1, color: color.muted, ...type.body }}>읽지 않은 알림 {unread}개</Text>
        <Pressable accessibilityRole="button" disabled={!unread} onPress={() => run(social.read())}
          style={{ opacity: unread ? 1 : 0.4, paddingHorizontal: 12, height: 36, borderRadius: radius.pill, justifyContent: 'center',
            backgroundColor: color.secondarySoft }}>
          <Text style={{ color: color.secondaryInk, fontWeight: '800' }}>모두 읽음</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="알림 설정" onPress={() => router.push({ pathname: '/', params: { tab: 'me', at: String(Date.now()) } })}
          style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="settings" size={20} color={color.muted} />
        </Pressable>
      </View>
      {!user && <Text style={{ color: color.muted }}>로그인하면 친구 요청, 여행 초대, 일정 소식을 여기서 받아요.</Text>}
      {!!user && list.isPending && <Loading />}
      {list.isError && <Failed title="알림을 불러오지 못했어요" hint={socialProblem(list.error)} busy={list.isFetching} onRetry={() => void list.refetch()} />}
      {list.data?.length === 0 && <Text style={{ color: color.muted }}>아직 알림이 없어요. 친구 요청, 여행 초대, 새 장소와 퀘스트 소식이 여기에 쌓여요.</Text>}
      {list.data?.map(n => <View key={n.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md,
        borderRadius: radius.lg, backgroundColor: n.read_at ? color.surface : color.primarySoft, borderWidth: 1,
        borderColor: n.read_at ? color.line : color.primary }}>
        <Pressable accessibilityRole="button" onPress={() => open(n)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          {n.actor ? <Face person={n.actor} size={44} /> : <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: color.accentSoft,
            alignItems: 'center', justifyContent: 'center' }}><Icon name="bell" size={22} color={color.accentInk} /></View>}
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: color.muted, ...type.caption }}>{kindLabels[n.kind]} · {when(n.created_at)}</Text>
            <Text style={{ color: color.text, ...type.body, fontWeight: n.read_at ? '600' : '800' }}>{noticeText(n)}</Text>
          </View>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="알림 삭제" hitSlop={8} onPress={() => run(social.remove(n.id))}>
          <Icon name="close" size={18} color={color.muted} />
        </Pressable>
      </View>)}
</Paper>
    </Screen>
  );
}
