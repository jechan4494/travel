import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { specs, type EventKind, type TripEvent } from '@/features/events/kinds';
import { emit, forget, offered, useEvents } from '@/features/events/store';
import { useAdventure } from '@/features/trips/useAdventure';
import { Btn } from '@/features/world/ui';
import { color, radius, spacing, type } from '@/theme/tokens';
import { member } from '@/types/adventure';

const names: Record<EventKind, string> = { trip_start: '여행 시작', trip_end: '전체 여행 종료', day_end: '하루 여행 종료', day_wrap: '하루 정리 권유', arrive: '목적지 도착', stay: '숙소 도착',
  near: '예정 장소 근처', close: '거의 도착 (말풍선)', discover: '새로운 장소 발견', mate_join: '동행자 합류', mate_near: '동행자가 가까이 (말풍선)', mate_accept: '동행자 퀘스트 수락', mate_new: '동행자 새 퀘스트',
  mate_part: '동행자 자기 몫 완료', mate_done: '동행자 퀘스트 완료', mate_note: '동행자 소식', coop_done: '공동 퀘스트 완료', surprise: '돌발 퀘스트', hidden: '숨겨진 퀘스트', recap: '밀린 소식 요약' };
const clock = () => Date.now();
const group: [string, EventKind[]][] = [['여행', ['trip_start', 'day_wrap', 'day_end', 'trip_end']], ['장소', ['near', 'close', 'arrive', 'stay', 'discover']],
  ['동행자', ['mate_join', 'mate_near', 'mate_new', 'mate_accept', 'mate_part', 'mate_done', 'coop_done', 'mate_note', 'recap']], ['퀘스트', ['surprise', 'hidden']]];

/** Plays any event on this phone only, with this trip's own names. Nothing is sent, unless an offered quest is accepted. */
export function EventLab() {
  const { data, trip, id } = useAdventure();
  const { queue, book, quiet } = useEvents();
  const [count, setCount] = useState(0);
  const me = id ?? '', mate = data?.members.find(m => m.user_id !== me)?.user_id ?? me, who = data ? member(data, mate) : '메이트';
  const place = data?.places.find(p => p.lat != null && p.lng != null), quest = data?.quests[0], spot = place?.label || place?.name || '도톤보리';
  const make = (kind: EventKind, n: number, at: number): TripEvent => {
    const base = { key: `lab:${kind}:${at}:${n}`, kind, at, scope: 'me' as const, ...(place ? { point: [place.lng!, place.lat!] as [number, number] } : {}) };
    const toQuest = quest ? { target: { type: 'quest' as const, id: quest.id } } : {}, toPlace = place ? { target: { type: 'place' as const, id: place.id } } : {};
    const all = data?.members.map(m => m.user_id) ?? [me];
    switch (kind) {
      case 'trip_start': return { ...base, who: all, title: '여행이 시작됐어요!', lines: [trip?.name ?? '여행', '이제 출발!'] };
      case 'trip_end': return { ...base, who: all, title: '여행을 무사히 마쳤어요', lines: [trip?.name ?? '여행', '다녀온 곳 3 · 완료한 퀘스트 5 · 사진 8'], target: { type: 'panel', panel: 'memories' }, action: '추억 보기' };
      case 'day_end': return { ...base, who: all, title: '오늘의 모험 끝!', lines: ['푹 쉬고 내일 또 떠나요'] };
      case 'day_wrap': return { ...base, title: '오늘 하루는 어땠나요?', body: '오늘의 모험을 정리해 보세요', target: { type: 'panel', panel: 'day-end' }, action: '정리하기' };
      case 'arrive': return { ...base, ...toPlace, who: [me], title: '도착했어요!', body: `${spot} 근처에 왔어요`, action: '도착 기록' };
      case 'stay': return { ...base, who: [me], title: '묵을곳에 돌아왔어요', body: '오늘도 수고했어요' };
      case 'near': return { ...base, ...toQuest, title: '근처에 진행할 수 있는 퀘스트가 있어요', body: quest?.name ?? '라멘 먹기' };
      case 'close': return { ...base, who: [me], title: '거의 도착', say: `거의 다 왔어! ${spot}까지 80m` };
      case 'discover': return { ...base, ...toPlace, who: [mate], title: `${who}님이 새로운 장소를 발견했어요`, body: spot };
      case 'mate_join': return { ...base, who: [mate, me], title: `${who}님이 합류했어요!`, body: '이제 같은 지도에서 함께 여행해요', target: { type: 'person', id: mate }, action: '인사하러 가기' };
      case 'mate_near': return { ...base, who: [mate], title: '메이트가 가까이 있어요', say: '여기 있었네!' };
      case 'coop_done': return { ...base, ...toQuest, who: all, title: '함께 해냈어요!', lines: [quest?.name ?? '둘이 사진 찍기', '모두 완료'] };
      case 'recap': return { ...base, who: [mate], title: '그동안 메이트 소식이 3개 있어요', lines: ['새 퀘스트 · 라멘 먹기', '장소 발견 · 도톤보리', '퀘스트 완료 · 기념품'], target: { type: 'panel', panel: 'quests' }, action: '퀘스트 보기' };
      case 'surprise': case 'hidden': { const hidden = kind === 'hidden';
        return { ...base, who: all, title: hidden ? '숨겨진 퀘스트를 발견했어요!' : '돌발 퀘스트가 나타났어요!', body: '지금 보이는 풍경 한 장 남기기', lines: ['서 있는 자리에서 마음에 드는 풍경을 찍어요.'],
          offer: { idea: 'lab', hidden, name: '지금 보이는 풍경 한 장 남기기', description: '서 있는 자리에서 마음에 드는 풍경을 찍어요.', category: 'photo', proof: 'photo', saved_id: null, together: false, reward: 50 } }; }
      default: return { ...base, ...toQuest, who: [mate], title: { mate_accept: `${who}님이 퀘스트를 시작했어요`, mate_new: `${who}님의 새 퀘스트`, mate_part: `${who}님이 자기 몫을 끝냈어요`, mate_done: `${who}님이 퀘스트를 완료했어요`, mate_note: `${who}님이 새 추억을 기록했어요` }[kind], body: quest?.name ?? '라멘 먹기' };
    }
  };
  const play = (...kinds: EventKind[]) => { const at = clock(); emit(...kinds.map((k, i) => make(k, count + i, at))); setCount(c => c + kinds.length); };
  const back = (...kinds: EventKind[]) => { play(...kinds); if (router.canGoBack()) router.dismissAll(); else router.replace('/'); };
  const log = book ? offered(book) : [];
  return <Screen title="이벤트 실험실" modal>
    <Text style={{ color: color.muted, ...type.caption }}>개발 빌드에서만 열려요. 이 휴대폰에서만 재생되고, 제안을 수락할 때만 진짜 퀘스트가 생겨요. 누르면 지도로 돌아가 재생해요.</Text>
    {!book && <Text style={{ color: color.accentInk, ...type.label }}>여행을 먼저 고르고 지도를 한 번 열어 주세요.</Text>}
    {group.map(([title, kinds]) => <Card key={title} title={title}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>{kinds.map(k => <Btn key={k} small tone={specs[k].tier === 'moment' ? 'butter' : 'mint'} label={names[k]} onPress={() => back(k)} />)}</View>
    </Card>)}
    <Card title="한꺼번에">
      <Btn small label="동시에 5개 (중요한 순서로)" onPress={() => back('mate_note', 'near', 'coop_done', 'arrive', 'surprise')} />
      <Btn small tone="plain" label="메이트 소식 4개 (한 장으로)" onPress={() => back('mate_new', 'mate_done', 'discover', 'mate_accept')} />
      <Btn small tone="plain" label="대기열에만 넣기" onPress={() => play('mate_done')} />
    </Card>
    <Card title="상태">
      <Line name="기다리는 이벤트" value={queue.waiting.length ? queue.waiting.map(e => names[e.kind]).join(', ') : '없음'} />
      <Line name="재생한 이벤트" value={String(Object.keys(queue.played).length)} />
      <Line name="돌발 퀘스트" value={quiet ?? '제안할 수 있음 (1분마다 확인)'} />
      <Line name="돌발 제안 기록" value={log.length ? log.slice(-4).map(e => `${e.idea}:${e.answer ?? '—'}`).join(', ') : '없음'} />
      <Btn small tone="plain" label="재생 기록 지우기" onPress={forget} />
    </Card>
  </Screen>;
}
function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return <View style={{ backgroundColor: color.surface, borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm }}>
    <Text accessibilityRole="header" style={{ color: color.text, ...type.heading }}>{title}</Text>{children}</View>;
}
const Line = ({ name, value }: { name: string; value: string }) => <View style={{ flexDirection: 'row', gap: spacing.md }}>
  <Text style={{ color: color.muted, ...type.caption }}>{name}</Text><Text style={{ flex: 1, textAlign: 'right', color: color.text, ...type.caption }}>{value}</Text></View>;
