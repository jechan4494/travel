// A mate suggested a quest: a small card over the map with [같이 하자!] [나중에]. Nothing is assigned until I accept.
// My own pending suggestions show as a quiet line I can take back.
import { useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated';
import { Text } from '@/components/Text';
import { Icon } from '@/components/Icon';
import { color, radius, shadow } from '@/theme/tokens';
import { member, placeName } from '@/types/adventure';
import { avatarOf } from '../characters';
import { useGame } from '../game';
import { quickKinds } from '../quest-flow';
import { Press } from '../ui';
import { Portrait } from './AvatarView';

export function ProposalBanner({ bottom }: { bottom: number }) {
  const game = useGame();
  const [busy, setBusy] = useState(false);
  const [now] = useState(() => Date.now());
  const ready = game.ready;
  if (!ready) return null;
  const { data } = ready;
  const incoming = game.proposals.filter(p => p.status === 'pending' && p.to_user === game.me);
  const answered = game.proposals.filter(p => p.status !== 'pending' && p.from_user === game.me && p.answered_at
    && now - Date.parse(p.answered_at) < 10 * 60_000);
  const first = incoming[0];
  if (!first) return null;
  const look = avatarOf(data.members.find(m => m.user_id === first.from_user));
  const kind = quickKinds.find(k => k.id === first.draft.category);
  const where = first.draft.saved_id ? placeName(data, first.draft.saved_id) : null;
  const answer = async (accept: boolean) => {
    setBusy(true);
    try { await game.answer(first, accept); } finally { setBusy(false); }
  };
  return (
    <Animated.View entering={FadeInDown.springify().damping(16)} exiting={FadeOut} accessibilityRole="alert"
      accessibilityLabel={`${member(data, first.from_user)}님의 퀘스트 제안: ${first.draft.name}`}
      style={{ position: 'absolute', left: 12, right: 72, bottom, backgroundColor: color.surface, borderRadius: radius.lg, padding: 12,
        gap: 10, ...shadow.float, borderWidth: 2, borderColor: color.secondary }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: color.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Portrait model={look.model} look={look.look} size={40} mood="happy" />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: color.secondaryInk, fontSize: 12, fontWeight: '800' }}>
            {member(data, first.from_user)}님이 새로운 퀘스트를 제안했어요!{incoming.length > 1 ? ` (+${incoming.length - 1})` : ''}</Text>
          <Text numberOfLines={2} style={{ color: color.text, fontSize: 15, lineHeight: 20, fontWeight: '800' }}>{first.draft.name}</Text>
          {(where || kind) && <Text numberOfLines={1} style={{ color: color.muted, fontSize: 12 }}>
            {[kind?.label, where].filter(Boolean).join(' · ')} · 수락하면 함께하는 퀘스트 +100 XP</Text>}
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}><Press label="같이 하자!" disabled={busy} onPress={() => void answer(true)} scaleTo={0.95}
          style={{ height: 46, borderRadius: radius.md, backgroundColor: color.primary, alignItems: 'center', justifyContent: 'center',
            flexDirection: 'row', gap: 6 }}>
          <Icon name="heart" size={16} color={color.onPrimary} active filled />
          <Text style={{ color: color.onPrimary, fontWeight: '800', fontSize: 15 }}>같이 하자!</Text>
        </Press></View>
        <View style={{ flex: 1 }}><Press label="나중에" disabled={busy} onPress={() => void answer(false)} scaleTo={0.95}
          style={{ height: 46, borderRadius: radius.md, backgroundColor: color.sunken, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: color.text, fontWeight: '800', fontSize: 15 }}>나중에</Text>
        </Press></View>
      </View>
      {answered.length > 0 && <Text style={{ color: color.muted, fontSize: 12 }}>
        {answered.map(p => `${member(data, p.to_user)}: ${p.status === 'accepted' ? '수락' : '다음에'} · ${p.draft.name}`).join('\n')}</Text>}
    </Animated.View>
  );
}
