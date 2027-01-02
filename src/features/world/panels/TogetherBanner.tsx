// Over the map, when the person looking is not on the same trip as their mates: what one saves is seen only by the members
// of that trip, so this says which trip that is and leads there in one tap.
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated';
import { Icon } from '@/components/Icon';
import { Text } from '@/components/Text';
import { socialProblem, useSocial } from '@/features/social/api';
import { missing } from '@/features/trips/together';
import { useBring, useCrews, useTogether } from '@/features/trips/useTogether';
import { confirmAction, notify } from '@/lib/dialog';
import { read } from '@/services/offline';
import { useSelection } from '@/stores/selection';
import { color, radius, shadow, type } from '@/theme/tokens';
import { member } from '@/types/adventure';
import { useGame, useToast } from '../game';
import { Item, Press } from '../ui';

export function TogetherBanner({ bottom, hidden, asked }: { bottom: number; /** Busy with something else. */ hidden: boolean;
  /** Inviting is on the card below already, or was put off. */ asked: boolean }) {
  const game = useGame(), social = useSocial(), client = useQueryClient(), select = useSelection(s => s.select), toast = useToast(s => s.show);
  const { advice, close, friends } = useTogether((game.ready?.data.members.length ?? 1) - 1);
  const [busy, setBusy] = useState(false);
  const elsewhere = advice?.kind === 'elsewhere' ? advice.crew.trip : null;
  // A new browser or phone never chose a trip: start on the one we share.
  useEffect(() => {
    if (!elsewhere || !game.me || useSelection.getState().ids[game.me] || read<string>('active-' + game.me)) return;
    select(game.me, elsewhere.id);
  }, [elsewhere, game.me, select]);
  if (!advice || hidden || advice.kind === 'alone' && asked) return null;
  const run = async (task: () => Promise<unknown>) => { setBusy(true); try { await task(); } catch (error) { notify('처리하지 못했어요', socialProblem(error)); } finally { setBusy(false); } };
  const view = advice.kind === 'invited' ? { icon: 'friends', title: `${advice.invitation.inviter.nickname}님이 ‘${advice.invitation.trip.name}’에 초대했어요`, body: '참여하면 장소와 일정이 서로 보여요.', go: '참여하기',
    run: () => run(async () => {
      const { trip_id } = await social.answerInvitation(advice.invitation.id, true);
      select(game.me, trip_id); await client.invalidateQueries({ queryKey: ['trips', game.me] });
      toast(`이제 ‘${advice.invitation.trip.name}’에서 함께해요`);
    }) }
    : advice.kind === 'elsewhere' ? { icon: 'users', title: `${advice.crew.mates.map(id => member(advice.crew.data, id)).join(', ')}님은 다른 여행에 있어요`, body: `함께하는 여행은 ‘${advice.crew.trip.name}’, 지금은 나 혼자만 있는 여행이에요.`, go: '그 여행 열기',
      run: async () => { select(game.me, advice.crew.trip.id); } }
      : { icon: 'addUser', title: '이 여행에는 아직 나 혼자예요', body: `${friends.length === 1 ? friends[0]!.card.nickname + '님을' : '친구를'} 초대하면 장소와 일정이 서로 보여요.`, go: '초대하기',
        run: async () => { game.open({ type: 'invite' }, 'full'); } };
  return <Animated.View entering={FadeInDown.duration(220)} exiting={FadeOut.duration(120)} testID="together" accessibilityRole="alert"
    style={{ position: 'absolute', left: 12, right: 72, bottom, maxWidth: 440, backgroundColor: color.surface, borderRadius: radius.lg, padding: 12, gap: 10, ...shadow.float }}>
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: color.secondarySoft, alignItems: 'center', justifyContent: 'center' }}><Icon name={view.icon} size={19} color={color.secondaryInk} /></View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={{ color: color.text, ...type.label }}>{view.title}</Text>
        <Text style={{ color: color.muted, ...type.caption }}>{view.body}</Text></View>
    </View>
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <View style={{ flex: 1.4 }}><Press label={view.go} disabled={busy} onPress={() => void view.run()} scaleTo={0.97}
        style={{ height: 44, borderRadius: radius.md, backgroundColor: color.primary, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: color.onPrimary, ...type.label }}>{view.go}</Text></Press></View>
      <View style={{ flex: 1 }}><Press label={advice.kind === 'invited' ? '초대 보기' : '닫기'} disabled={busy} scaleTo={0.97}
        onPress={() => { if (advice.kind === 'invited') router.push({ pathname: '/invite', params: { id: advice.invitation.id } }); else close(advice.key); }}
        style={{ height: 44, borderRadius: radius.md, backgroundColor: color.sunken, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: color.text, ...type.label }}>{advice.kind === 'invited' ? '초대 보기' : '닫기'}</Text></Press></View>
    </View>
  </Animated.View>;
}

/** On the shared trip: what I had saved on a trip of my own can come along. */
export function BringPlaces() {
  const game = useGame(), crews = useCrews(), bring = useBring();
  const [busy, setBusy] = useState(false);
  const ready = game.ready;
  if (!ready || ready.data.members.length < 2 || game.phase !== 'PLANNING' && game.phase !== 'ACTIVE') return null;
  const mine = crews.filter(c => !c.mates.length && c.trip.owner_id === game.me).map(c => ({ c, n: missing(c.data.places, ready.data.places).length })).filter(x => x.n);
  return <>{mine.map(({ c, n }) => <Item key={c.trip.id} icon="plus" title={busy ? '가져오는 중…' : `‘${c.trip.name}’에서 장소 ${n}곳 가져오기`} hint="혼자 만든 여행에 담은 장소, 묵을곳, 일정을 이 여행에 복사해요"
    onPress={() => { if (!busy) confirmAction(`장소 ${n}곳을 가져올까요?`, `묵을곳과 날짜가 맞는 일정도 함께 복사해서 메이트 모두에게 보여요. ‘${c.trip.name}’ 여행은 그대로 남아요.`, () => {
      setBusy(true);
      bring(c, ready).then(done => game.toast(`장소 ${done}곳을 가져왔어요`))
        .catch(() => notify('다 가져오지 못했어요', '가져온 것은 저장됐어요. 연결을 확인하고 다시 누르면 남은 것만 가져와요.')).finally(() => setBusy(false));
    }, '가져오기'); }} />)}</>;
}
