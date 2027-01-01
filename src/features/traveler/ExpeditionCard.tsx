import { useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import { Icon } from '@/components/Icon';
import { confirmAction, notify } from '@/lib/dialog';
import { ApiError } from '@/services/api';
import { color, radius, spacing, type } from '@/theme/tokens';
import { useGame } from '@/features/world/game';
import { Btn, Fold, Item, Meter, P, Pill } from '@/features/world/ui';
import { useExpedition, useTravelerActions } from './api';
import { canFinish, canStart, hintOf, homeLine, missing, previewLines, resultLines, slotIcons, stateOf, type Expedition, type ExpeditionQuest, type Slot } from './words';

/** My own side of the trip: four quests, where they stand, and beginning and ending it. XP comes by itself when a record is saved. */
export function ExpeditionCard() {
  const game = useGame();
  const ready = game.ready!;
  const e = useExpedition(ready.trip.id, ready.data).data;
  const { start, plan, choose, finish } = useTravelerActions();
  const [busy, setBusy] = useState(false);
  const [changing, setChanging] = useState<Slot | null>(null);
  const [ending, setEnding] = useState(false);
  if (!e) return null;
  const trip = ready.trip.id, hint = hintOf(e), home = homeLine(e), over = e.state === 'settled' || e.state === 'ended';
  const done = e.quests.filter(q => q.done).length;
  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    try { await work(); }
    catch (error) { notify('잠시 후 다시 시도해 주세요', error instanceof ApiError && error.status !== 409 ? error.message : '그사이 원정 상태가 바뀌었을 수 있어요. 받은 보상은 사라지지 않아요.'); }
    finally { setBusy(false); }
  };
  const begin = () => e.home === 'none'
    ? confirmAction('출발지 없이 시작할까요?', '첫 활동을 남기기 전까지 마이 탭에서 사는 도시를 정하면 거리 보상을 받을 수 있어요.', () => void run(() => start(trip)), '시작하기')
    : void run(() => start(trip));
  return <View style={{ gap: spacing.sm, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: color.accentSoft }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      <Icon name="trophy" size={20} color={color.accentInk} active />
      <Text accessibilityRole="header" style={{ flex: 1, color: color.text, ...type.heading }}>내 원정 퀘스트 {done}/{e.quests.length}</Text>
      {e.earned > 0 && <Text style={{ color: color.accentInk, ...type.label, fontWeight: '800' }}>+{e.earned} XP</Text>}
    </View>
    <View style={{ flexDirection: 'row' }}><Meter value={done / e.quests.length} color={color.accent} /></View>
    {canStart(e) && <Btn icon="flag" label="내 원정 시작하기" disabled={busy} onPress={begin} />}
    {canFinish(e) && !ending && <Btn icon="gift" tone={e.phase === 'COMPLETED' ? 'pink' : 'plain'} label="내 원정 마치기" disabled={busy} onPress={() => setEnding(true)} />}
    {ending && canFinish(e) && <Ending e={e} busy={busy} cancel={() => setEnding(false)}
      finish={anyway => void run(async () => { await finish(trip, anyway); setEnding(false); })} />}
    {!!hint && <P soft>{hint}</P>}
    <Fold title={over ? '퀘스트와 정산 내역' : '퀘스트 보기'} open={!over}>
      {e.quests.map(q => <QuestRow key={q.slot} q={q} busy={busy} choosing={changing === q.slot} toggle={() => setChanging(changing === q.slot ? null : q.slot)}
        confirm={q.slot === 'prep' && !q.done && e.open && (e.phase === 'PLANNING' || e.phase === 'ACTIVE') ? () => void run(() => plan(trip)) : null}
        choose={id => void run(async () => { await choose(trip, q.slot, id); setChanging(null); })} />)}
      {over && resultLines(e.rows, e.settlement.km).map(line => <P key={line} soft>{line}</P>)}
      {over && e.stamps.length > 0 && <P soft>스탬프 {e.stamps.map(s => s.name).join(', ')}</P>}
    </Fold>
    {!!home && <P soft>{home}</P>}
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

/** What ending now would give, before anything is final. */
function Ending({ e, busy, cancel, finish }: { e: Expedition; busy: boolean; cancel: () => void; finish: (anyway: boolean) => void }) {
  const s = e.settlement, lacks = missing(s);
  const late = e.home === 'none';
  const end = () => confirmAction('내 원정을 마칠까요?', '마친 뒤에 남긴 기록은 저장되지만 경험치는 더 받지 않아요. 일행의 원정은 그대로예요.', () => finish(!!lacks), '마치기');
  return <View style={{ gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: color.surface }}>
    <P bold>{lacks ? '아직 정산할 수 없어요' : `추가로 받을 경험치 ${s.due} XP`}</P>
    {lacks ? <P soft>{`정산에 필요한 활동: ${lacks}. 지금 마치면 남은 보상 없이 끝나요.`}</P> : !s.block && previewLines(s).map(line => <P key={line} soft>{line}</P>)}
    {!lacks && !s.block && <P soft>{`총 ${s.total} XP 중 ${s.paid} XP는 이미 받았어요.`}</P>}
    {late && <P soft>출발지가 없어서 거리 보상은 빠져요.</P>}
    <Btn icon="check" label={lacks ? '남은 보상 없이 마치기' : '보상 정산하기'} tone={lacks ? 'plain' : 'pink'} disabled={busy} onPress={end} />
    <Btn tone="plain" label="여행 계속하기" disabled={busy} onPress={cancel} />
  </View>;
}
