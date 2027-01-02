import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import { Icon } from '@/components/Icon';
import { Screen } from '@/components/Screen';
import { confirmAction, notify } from '@/lib/dialog';
import { codeLink, shareText } from '@/features/social/Share';
import { Btn, Card, Failed, Loading, P, Section } from '@/features/world/ui';
import { StyleChoice } from '@/features/world/panels/StopPanels';
import { useAdventure } from '@/features/trips/useAdventure';
import { ApiError } from '@/services/api';
import { color, radius, spacing, type } from '@/theme/tokens';
import { useExpedition, useOwnNews, useTraveler, useTravelerActions } from './api';
import { HomePicker } from './HomePicker';
import { Stamp } from './Badge';
import { slotNames } from './collection';
import { canFinish, canStart, hintOf, missing, previewLines, resultLines, shareLine, slotIcons, type Expedition } from './words';

const num = (n: number) => n.toLocaleString('ko-KR');
/** Back to the map that is already open underneath: a second one on top would take its live updates. */
const toTab = (tab: string) => router.dismissTo({ pathname: '/', params: { tab, at: String(Date.now()) } });
const close = () => { if (router.canGoBack()) router.back(); else router.replace('/'); };

/** My expedition, one moment at a time: what it is (reveal), setting out (start), ending it (settle), and what came of it (result). */
export default function ExpeditionScreen() {
  const { trip, view, learn } = useLocalSearchParams<{ trip: string; view?: 'start' | 'settle'; learn?: string }>();
  const query = useExpedition(trip);
  const e = query.data;
  if (!e) return <Screen modal title="나의 원정">{query.isError
    ? <Failed title="원정을 불러오지 못했어요" busy={query.isFetching} onRetry={() => void query.refetch()} /> : <Loading />}</Screen>;
  if (e.state === 'settled' || e.state === 'ended') return <Result e={e} />;
  if (view === 'start') return <Start e={e} trip={trip} />;
  if (view === 'settle') return <Settle e={e} trip={trip} />;
  return <Reveal e={e} trip={trip} learn={learn === '1'} />;
}

function Banner({ e, children }: { e: Expedition; children?: ReactNode }) {
  return <View style={{ alignItems: 'center', gap: spacing.sm, padding: spacing.xl, borderRadius: radius.lg, backgroundColor: color.accentSoft }}>
    <Icon name="trophy" size={32} color={color.accentInk} active />
    <Text style={{ color: color.text, fontFamily: 'Jua', fontSize: 28, lineHeight: 36, textAlign: 'center' }}>{e.city} 원정</Text>
    {!!e.theme && <Text style={{ color: color.accentInk, ...type.body, fontWeight: '800', textAlign: 'center' }}>{e.theme}</Text>}
    {children}
  </View>;
}

function Line({ icon, label, value }: { icon: string; label: string; value: string }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
    <Icon name={icon} size={18} color={color.primaryInk} active />
    <Text style={{ flex: 1, color: color.text, ...type.body }}>{label}</Text>
    <Text style={{ color: color.accentInk, ...type.label, fontWeight: '800' }}>{value}</Text>
  </View>;
}

function Reveal({ e, trip, learn }: { e: Expedition; trip: string; learn: boolean }) {
  const { meet } = useTravelerActions();
  const told = useRef(false);
  useEffect(() => {
    if (told.current || e.met) return;
    told.current = true;
    void meet(trip).catch(() => {});
  }, [e.met, meet, trip]);
  return <Screen modal title={e.mate ? '당신도 이번 원정에 참여합니다' : '새 원정이 생겼어요'} footer={<View testID="expedition-reveal" style={{ gap: spacing.sm }}>
    {!learn && <Btn icon="flag" label="원정 퀘스트 확인하기" onPress={() => toTab('quests')} />}
    <Btn icon="map" tone={learn ? 'pink' : 'plain'} label="지도에서 시작하기" onPress={() => toTab('map')} />
  </View>}>
    <Banner e={e} />
    {!learn && <HowToTravel trip={trip} />}
    <Section title="나의 원정 퀘스트">
      {e.quests.map(q => <Line key={q.slot} icon={slotIcons[q.slot]} label={q.name} value={`+${q.xp} XP`} />)}
      <P soft>{`모두 마치면 +${e.all_bonus} XP. 마음에 들지 않는 퀘스트는 완료하기 전에 바꿀 수 있고, 일행의 퀘스트는 바뀌지 않아요.`}</P>
    </Section>
    <Card>
      {e.home === 'set' ? <>
        <P bold>{e.ahead_km == null ? `출발지 ${e.home_name}` : `${e.home_name}에서 ${num(e.ahead_km)}km · 거리 보상 최대 +${e.ahead_xp} XP`}</P>
        <P soft>출발지와 거리는 나에게만 보여요.</P>
      </> : <>
        <P bold>출발지를 정하면 거리 보상도 받아요</P>
        <P soft>사는 도시만 골라요. 일행마다 따로 정하고 서로에게 보이지 않아요.</P>
        {!learn && <Btn small tone="plain" icon="pin" label="출발지 정하기" onPress={() => router.replace({ pathname: '/expedition', params: { trip, view: 'start' } })} />}
      </>}
    </Card>
    {e.mate && <P soft>합류한 뒤에 남긴 활동부터 내 경험치가 돼요.</P>}
  </Screen>;
}

/** 계획형 / 자유형, right after the trip is made. Passing it by is "later": it is offered again on the map. */
function HowToTravel({ trip }: { trip: string }) {
  const state = useAdventure(trip), { mine } = state.data ?? {};
  const [later, setLater] = useState(false);
  if (!mine || later) return null;
  return <Section title="이번 여행은 어떻게 떠날까요?">
    <StyleChoice value={mine.style} busy={state.busy} onPick={style => void state.act('mine', { style })} />
    <P soft>언제든 바꿀 수 있고, 일정과 기록은 그대로예요. 메이트는 각자 골라요.</P>
    {!mine.style && <Btn small tone="plain" label="나중에 선택" onPress={() => setLater(true)} />}
  </Section>;
}

function useRun() {
  const [busy, setBusy] = useState(false);
  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    try { await work(); }
    catch (error) { notify('저장하지 못했어요', error instanceof ApiError && error.status !== 409 ? error.message : '그사이 원정 상태가 바뀌었을 수 있어요. 받은 경험치는 사라지지 않아요.'); }
    finally { setBusy(false); }
  };
  return [busy, run] as const;
}

/** Setting out. Before the trip begins this is only where home is chosen. */
function Start({ e, trip }: { e: Expedition; trip: string }) {
  const { start } = useTravelerActions();
  const [busy, run] = useRun();
  const ready = canStart(e);
  return <Screen modal title={ready ? '떠날 준비가 되었나요?' : '나의 출발지'} footer={<View style={{ gap: spacing.sm }}>
    {ready && <Btn icon="flag" label={e.home === 'set' ? '모험 시작하기' : '출발지 없이 시작하기'} tone={e.home === 'set' ? 'pink' : 'plain'} disabled={busy}
      onPress={() => void run(async () => { await start(trip); toTab('quests'); })} />}
    <Btn tone="plain" label={ready ? '나중에 할게요' : '닫기'} disabled={busy} onPress={close} />
  </View>}>
    <Banner e={e}>
      {e.home === 'set' && <P bold>{[`${e.home_name} → ${e.city}`, e.ahead_km != null && `${num(e.ahead_km)}km`].filter(Boolean).join(' · ')}</P>}
      {e.home === 'set' && e.ahead_xp > 0 && <P soft>{`거리 보상 최대 +${e.ahead_xp} XP`}</P>}
    </Banner>
    {e.home === 'set' ? <P soft>시작하면 이번 원정의 출발지가 정해져요. 시작 버튼을 누르지 않아도 첫 활동을 남기면 자동으로 시작돼요.</P>
      : e.home === 'missed' ? <P soft>이미 첫 활동을 남겨서 이번 원정에는 거리 보상이 없어요. 지금 정하면 다음 원정부터 적용돼요.</P>
        : <P soft>첫 활동을 남기기 전까지 정하면 거리 보상을 받아요. 그 뒤에는 이번 원정에 적용되지 않아요.</P>}
    {e.home !== 'set' && <HomePicker />}
  </Screen>;
}

function Settle({ e, trip }: { e: Expedition; trip: string }) {
  const { finish } = useTravelerActions();
  const [busy, run] = useRun();
  const s = e.settlement, lacks = missing(s), hint = hintOf(e);
  // Done here, the same route shows the result: the state has changed.
  const end = () => confirmAction('내 원정을 마칠까요?', '마친 뒤에 남긴 기록은 저장되지만 경험치는 더 받지 않아요. 일행의 원정은 그대로예요.',
    () => void run(() => finish(trip, !!lacks)), '마치기');
  return <Screen modal title="보상을 확인하세요" footer={<View style={{ gap: spacing.sm }}>
    {canFinish(e) && <Btn icon={lacks ? 'check' : 'gift'} label={busy ? '정산하는 중…' : lacks ? '남은 보상 없이 마치기' : '보상 정산하기'} tone={lacks ? 'plain' : 'pink'} disabled={busy} onPress={end} />}
    <Btn tone="plain" label="여행 계속하기" disabled={busy} onPress={close} />
  </View>}>
    <Banner e={e} />
    {lacks ? <Card tone="butter"><P bold>아직 정산할 수 없어요</P><P soft>{`필요한 활동: ${lacks}. 지금 마치면 남은 보상 없이 끝나요.`}</P></Card>
      : s.block ? <Card><P>{hint}</P></Card> : <Card>
        {previewLines(s).map(line => <P key={line}>{line}</P>)}
        <P soft>{`총 ${s.total} XP 중 ${s.paid} XP는 이미 받았어요.`}</P>
        <Text style={{ color: color.accentInk, fontFamily: 'Jua', fontSize: 24 }}>{`추가로 받을 경험치 ${s.due} XP`}</Text>
      </Card>}
    {!lacks && !s.block && e.quests.some(q => !q.done) && <P soft>{`아직 남은 퀘스트: ${e.quests.filter(q => !q.done).map(q => q.name).join(', ')}. 모두 마치면 +${e.all_bonus} XP를 더 받아요.`}</P>}
    {!s.block && e.home === 'missed' && <P soft>첫 활동을 남길 때 출발지가 없어서 거리 보상은 없어요.</P>}
  </Screen>;
}

function Result({ e }: { e: Expedition }) {
  const t = useTraveler().data;
  const news = useOwnNews(true);
  const settled = e.state === 'settled', grown = !!news && e.level > news.level_before;
  return <Screen modal title={settled ? '원정을 완료했어요!' : '원정을 마쳤어요'} footer={<View style={{ gap: spacing.sm }}>
    <Btn icon="user" label="여행자 기록 보기" onPress={() => toTab('me')} />
    <View style={{ flexDirection: 'row', gap: spacing.sm }}>
      <Btn grow tone="plain" icon="map" label="홈으로" onPress={() => toTab('map')} />
      {settled && <Btn grow tone="plain" icon="share" label="공유하기" onPress={() => void shareText(shareLine(e), codeLink('code', '').replace(/\/join.*$/, ''))} />}
    </View>
  </View>}>
    <Banner e={e}>
      {grown && <View style={{ paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: radius.lg, backgroundColor: color.accent }}>
        <Text style={{ color: color.accentInk, fontFamily: 'Jua', fontSize: 22 }}>{`Lv.${news.level_before} → Lv.${e.level}${t && t.rank_level > news.level_before ? ' ' + t.rank : ''}`}</Text></View>}
      <Text style={{ color: color.accentInk, fontFamily: 'Jua', fontSize: 30 }}>{`+${e.earned} XP`}</Text>
      {!!news && news.xp < e.earned && <P soft>{`이번에 새로 받은 경험치 ${news.xp} XP`}</P>}
    </Banner>
    <Card>
      <P bold>{`퀘스트 ${e.quests.filter(q => q.done).length}/${e.quests.length}`}</P>
      {resultLines(e.rows, e.settlement.km).map(line => <P key={line}>{line}</P>)}
      {!e.rows.length && <P soft>{hintOf(e) ?? '이번 원정에서 받은 경험치는 없어요. 기록은 그대로 남아 있어요.'}</P>}
    </Card>
    {e.stamps.length > 0 && <Section title="새 스탬프"><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
      {e.stamps.map(s => <Stamp key={s.kind + s.name} stamp={s} gold={!!t?.style?.stamp} />)}
    </View></Section>}
    {!!news && !!t?.fresh?.length && <Section title="새로 얻은 것">
      {t.fresh.map(x => <P key={x.slot + x.name}>{`${slotNames[x.slot]} · ${x.name}`}</P>)}
      <Btn small tone="plain" icon="gift" label="보상 확인하기" onPress={() => router.push({ pathname: '/collection', params: { tab: 'looks' } })} />
    </Section>}
    {!!t && <P soft>{`다음 레벨까지 ${num(t.next - t.xp)} XP${settled ? '. 거리는 나에게만 보이고, 공유할 때도 빠져요.' : ''}`}</P>}
  </Screen>;
}
