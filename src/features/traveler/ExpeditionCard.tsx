import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import { Icon } from '@/components/Icon';
import { notify } from '@/lib/dialog';
import { ApiError } from '@/services/api';
import { color, radius, spacing, type } from '@/theme/tokens';
import { useGame } from '@/features/world/game';
import { Btn, Fold, Item, Meter, P, Pill } from '@/features/world/ui';
import { useExpedition, useTravelerActions } from './api';
import { canFinish, canStart, hintOf, homeLine, resultLines, slotIcons, stateOf, type ExpeditionQuest, type Slot } from './words';

/** My own side of the trip: four quests, where they stand, and beginning and ending it. XP comes by itself when a record is saved. */
export function ExpeditionCard() {
  const game = useGame();
  const ready = game.ready!;
  const e = useExpedition(ready.trip.id, ready.data).data;
  const { plan, choose } = useTravelerActions();
  const [busy, setBusy] = useState(false);
  const [changing, setChanging] = useState<Slot | null>(null);
  if (!e) return null;
  const trip = ready.trip.id, hint = hintOf(e), home = homeLine(e), over = e.state === 'settled' || e.state === 'ended';
  const done = e.quests.filter(q => q.done).length;
  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    try { await work(); }
    catch (error) { notify('잠시 후 다시 시도해 주세요', error instanceof ApiError && error.status !== 409 ? error.message : '그사이 원정 상태가 바뀌었을 수 있어요. 받은 보상은 사라지지 않아요.'); }
    finally { setBusy(false); }
  };
  const open = (view: string) => router.push({ pathname: '/expedition', params: { trip, view } });
  return <View style={{ gap: spacing.sm, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: color.accentSoft }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      <Icon name="trophy" size={20} color={color.accentInk} active />
      <Text accessibilityRole="header" style={{ flex: 1, color: color.text, ...type.heading }}>내 원정 퀘스트 {done}/{e.quests.length}</Text>
      {e.earned > 0 && <Text style={{ color: color.accentInk, ...type.label, fontWeight: '800' }}>+{e.earned} XP</Text>}
    </View>
    <View style={{ flexDirection: 'row' }}><Meter value={done / e.quests.length} color={color.accent} /></View>
    {!!e.theme && <P soft>{e.theme}</P>}
    {canStart(e) && <Btn icon="play" label="내 원정 시작하기" disabled={busy} onPress={() => open('start')} />}
    {canFinish(e) && <Btn icon="gift" tone={e.phase === 'COMPLETED' || done === e.quests.length ? 'pink' : 'plain'} label="내 원정 마치기" disabled={busy} onPress={() => open('settle')} />}
    {over && <Btn tone="plain" icon="trophy" label="원정 결과 보기" onPress={() => open('result')} />}
    {!!hint && <P soft>{hint}</P>}
    <Fold title={over ? '퀘스트와 정산 내역' : '퀘스트 보기'} open={!over}>
      {e.quests.map(q => <QuestRow key={q.slot} q={q} busy={busy} choosing={changing === q.slot} toggle={() => setChanging(changing === q.slot ? null : q.slot)}
        confirm={q.slot === 'prep' && !q.done && e.open && (e.phase === 'PLANNING' || e.phase === 'ACTIVE') ? () => void run(() => plan(trip)) : null}
        choose={id => void run(async () => { await choose(trip, q.slot, id); setChanging(null); })} />)}
      {!!e.hidden && !over && <View style={{ flexDirection: 'row', gap: spacing.md, paddingVertical: spacing.sm }}>
        <Icon name="sparkle" size={20} color={color.accentInk} active />
        <View style={{ flex: 1, gap: 4, minWidth: 0 }}>
          <Text style={{ color: color.text, ...type.body, fontWeight: '700' }}>{e.hidden.name} <Text style={{ color: color.accentInk, fontWeight: '800' }}>+{e.hidden.xp} XP</Text></Text>
          <P soft>{e.hidden.description}</P>
          <View style={{ flexDirection: 'row' }}><Pill label="숨겨진 퀘스트 · 마칠 때 지급" tone="secondary" /></View>
        </View>
      </View>}
      {over && resultLines(e.rows, e.settlement.km).map(line => <P key={line} soft>{line}</P>)}
      {over && e.stamps.length > 0 && <P soft>스탬프 {e.stamps.map(s => s.name).join(', ')}</P>}
    </Fold>
    {!!home && <P soft>{home}</P>}
    {e.home === 'none' && e.open && !over && !canStart(e) && <Btn small tone="plain" icon="pin" label="출발지 정하기" onPress={() => open('start')} />}
  </View>;
}

function QuestRow({ q, busy, choosing, toggle, confirm, choose }: { q: ExpeditionQuest; busy: boolean; choosing: boolean; toggle: () => void;
  confirm: (() => void) | null; choose: (id: string) => void }) {
  const state = stateOf(q);
  return <View style={{ gap: spacing.sm, paddingVertical: spacing.sm }}>
    <View style={{ flexDirection: 'row', gap: spacing.md }}>
      <Icon name={slotIcons[q.slot]} size={20} color={q.done ? color.primaryInk : color.muted} active={q.done} />
      <View style={{ flex: 1, gap: 4, minWidth: 0 }}>
        <Text style={{ color: color.text, ...type.body, fontWeight: '700' }}>{q.name} <Text style={{ color: color.accentInk, fontWeight: '800' }}>+{q.xp} XP</Text></Text>
        {!q.done && <P soft>{q.description}</P>}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'center' }}>
          <Pill label={state.label} tone={state.tone} />
          {q.done && q.slot === 'explore' && <Pill label={q.verified ? 'GPS 인증' : '내 기록'} tone="muted" />}
          {confirm && q.ready && <Btn small icon="check" label="내 계획 확인 완료" disabled={busy} onPress={confirm} />}
          {q.options.length > 0 && <Btn small tone="plain" icon="shuffle" label={choosing ? '그대로 둘게요' : '다른 퀘스트'} disabled={busy} onPress={toggle} />}
        </View>
      </View>
    </View>
    {choosing && <View style={{ gap: spacing.sm, paddingLeft: spacing.lg }}>
      <P soft>나에게만 적용되고 보상은 같아요. 완료한 뒤에는 바꿀 수 없어요.</P>
      {q.options.map(o => <Item key={o.id} icon={slotIcons[q.slot]} title={o.common ? `${o.name} (원래 추천)` : o.name} hint={o.description} onPress={() => { if (!busy) choose(o.id); }} />)}
    </View>}
  </View>;
}
