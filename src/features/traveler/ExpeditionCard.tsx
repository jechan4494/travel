import { useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import { Icon } from '@/components/Icon';
import { notify } from '@/lib/dialog';
import { ApiError } from '@/services/api';
import { color, radius, spacing, type } from '@/theme/tokens';
import { useGame } from '@/features/world/game';
import { Btn, Fold, Meter, P, Pill } from '@/features/world/ui';
import { useExpedition, useTravelerActions } from './api';
import { hintOf, nextClaim, resultLines, settledLines, slotIcons, stateOf, type Slot } from './words';

/** The four quests every traveller has on a trip, their own, and the button that collects what they earned. */
export function ExpeditionCard() {
  const game = useGame();
  const ready = game.ready!;
  const e = useExpedition(ready.trip.id, ready.data).data;
  const { claim, swap } = useTravelerActions();
  const [busy, setBusy] = useState(false);
  if (!e) return null;
  const next = nextClaim(e), hint = hintOf(e);
  const done = e.quests.filter(q => q.done).length;
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    try { await work(); }
    catch (error) { notify('잠시 후 다시 시도해 주세요', error instanceof ApiError ? error.message : '보상은 사라지지 않아요.'); }
    finally { setBusy(false); }
  };
  const collect = () => run(async () => {
    const r = await claim(ready.trip.id);
    if (!r.gained) { game.toast(hintOf(r) ?? '이미 모두 받았어요'); return; }
    const grown = r.level > e.level;
    game.celebrate({ title: r.settled && !e.settled ? '원정 완료!' : '보상 획득!', xp: r.gained, unit: 'XP', kind: grown ? 'level' : 'quest', icon: 'trophy',
      lines: [...(r.settled ? settledLines(e, r) : []), ...(grown ? [`여행자 Lv.${e.level} → Lv.${r.level}`] : [])],
      levelUp: grown, confetti: grown || r.settled, show: r.settled ? 12_000 : undefined });
  });
  const change = (slot: Slot) => run(async () => { await swap(ready.trip.id, slot); });
  return <View style={{ gap: spacing.sm, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: color.accentSoft }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      <Icon name="trophy" size={20} color={color.accentInk} active />
      <Text accessibilityRole="header" style={{ flex: 1, color: color.text, ...type.heading }}>내 원정 퀘스트 {done}/{e.quests.length}</Text>
      {e.earned > 0 && <Text style={{ color: color.accentInk, ...type.label, fontWeight: '800' }}>+{e.earned} XP</Text>}
    </View>
    <View style={{ flexDirection: 'row' }}><Meter value={done / e.quests.length} color={color.accent} /></View>
    {next && <Btn icon="gift" label={next.label} disabled={busy} onPress={() => void collect()} />}
    {!!hint && <P soft>{hint}</P>}
    <Fold title={e.settled ? '퀘스트와 정산 내역' : '퀘스트 보기'} open={!e.settled && e.phase !== 'COMPLETED'}>
      {e.quests.map(q => { const state = stateOf(q); return <View key={q.slot} style={{ flexDirection: 'row', gap: spacing.md, paddingVertical: spacing.sm }}>
        <Icon name={slotIcons[q.slot]} size={20} color={q.done ? color.primaryInk : color.muted} active={q.done} />
        <View style={{ flex: 1, gap: 4, minWidth: 0 }}>
          <Text style={{ color: color.text, ...type.body, fontWeight: '700' }}>{q.name} <Text style={{ color: color.accentInk, fontWeight: '800' }}>+{q.xp} XP</Text></Text>
          {!q.paid && <P soft>{q.description}</P>}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'center' }}>
            <Pill label={state.label} tone={state.tone} />
            {q.done && q.slot === 'explore' && <Pill label={q.verified ? 'GPS 인증' : '내 기록'} tone="muted" />}
            {!q.done && q.swaps > 0 && (e.phase === 'PLANNING' || e.phase === 'ACTIVE') && <Btn small tone="plain" icon="shuffle" label="다른 퀘스트" disabled={busy} onPress={() => void change(q.slot)} />}
          </View>
        </View>
      </View>; })}
      {e.settled && resultLines(e).map(line => <P key={line} soft>{line}</P>)}
    </Fold>
    {!e.settled && !e.block && e.phase !== 'COMPLETED' && (e.home ? e.ahead_km != null && <P soft>{`예상 원정 거리 ${e.ahead_km.toLocaleString('ko-KR')}km (직선) · 거리 보상 최대 +${e.ahead_xp} XP`}</P>
      : <P soft>마이 탭에서 사는 도시를 정하면 거리 보상도 받을 수 있어요.</P>)}
  </View>;
}
