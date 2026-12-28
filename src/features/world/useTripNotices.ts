import * as Haptics from 'expo-haptics';
import { useEffect, useRef } from 'react';
import { level } from '@/features/gamification/rules';
import type { Trip } from '@/features/trips/model';
import { iga } from '@/lib/korean';
import { member, type Snapshot } from '@/types/adventure';
import { useReward, useToast } from './game';
import type { Stage } from './stage';

const buzz = () => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});

/**
 * What the map says when something happens on this trip: the partner's latest activity, places they want to go,
 * and level-ups or badges. Each compares with what this screen saw last for the same trip, so opening or
 * switching trips never replays old events.
 */
export function useTripNotices(data: Snapshot | undefined, trip: Trip | undefined, me: string, stage: Stage) {
  const toast = useToast(s => s.show);
  const showReward = useReward(s => s.show);
  // When the partner completes or records something, their character reacts on my map too.
  const lastSeen = useRef<{ trip: string; id: string } | null>(null);
  useEffect(() => {
    if (!data || !trip) return;
    const latest = data.activity[0];
    // The first snapshot of each trip only marks where we are (switching trips must not replay its last event);
    // an empty history must not swallow the next event.
    if (lastSeen.current?.trip !== trip.id) { lastSeen.current = { trip: trip.id, id: latest?.id ?? '' }; return; }
    if (!latest || latest.id === lastSeen.current.id) return;
    lastSeen.current = { trip: trip.id, id: latest.id };
    if (latest.user_id === me) return;
    const who = member(data, latest.user_id);
    const what = { quest_status: ['퀘스트를 진행했어요', 'celebrate'], record: ['새 추억을 기록했어요', 'photo'],
      visit: ['장소에 도착했어요', 'jump'], spot: ['새 장소를 지도에 추가했어요', 'love'],
      quest_create: ['새 퀘스트를 만들었어요', 'love'], join: ['여행에 참여했어요! 이제 같이 다녀요', 'love'],
      quest_done: ['퀘스트에서 자기 몫을 완료했어요', 'celebrate'], place_plan: ['장소 계획을 바꿨어요', 'jump'],
      schedule: ['일정을 추가했어요', 'jump'], leave: ['여행에서 나갔어요', 'jump'] }[latest.action] as [string, 'celebrate'] | undefined;
    // Says which quest, so it can be looked for.
    const made = latest.action === 'quest_create' ? data.quests.filter(q => q.created_by === latest.user_id).sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''))[0] : undefined;
    if (what) { toast(made ? `${who}: 새 퀘스트 ‘${made.name}’` : `${who}: ${what[0]}`); stage.perform([latest.user_id], what[1]); }
  }, [data, trip, me, stage, toast]);

  // The partner added places they want to go: say so at once (the home banner and 가고 싶은 곳 keep it).
  const wishSeen = useRef<{ trip?: string; ids?: Set<string> }>({});
  useEffect(() => {
    if (!data || !trip) return;
    const ids = new Set(data.places.filter(p => p.favorite).map(p => p.id));
    const prior = wishSeen.current;
    wishSeen.current = { trip: trip.id, ids };
    if (prior.trip !== trip.id || !prior.ids) return;
    const added = data.places.filter(p => ids.has(p.id) && !prior.ids!.has(p.id) && p.created_by && p.created_by !== me);
    if (!added.length) return;
    const first = added[0]!;
    toast(`${iga(member(data, first.created_by!))} 가고 싶은 곳을 추가했어요: ${first.label || first.name}${added.length > 1 ? ` 외 ${added.length - 1}곳` : ''}`);
    stage.perform([first.created_by!], 'love');
    buzz();
  }, [data, trip, me, stage, toast]);

  // Level up and achievement unlocks, compared with what this screen saw last.
  const seen = useRef<{ trip?: string; level?: number; badges?: string[] }>({});
  useEffect(() => {
    if (!data || !trip || !me) return;
    const rank = level(data.xp).rank;
    const prior = seen.current;
    if (prior.trip === trip.id) {
      const unlocked = data.badges.filter(b => !prior.badges?.includes(b));
      if (prior.level != null && rank > prior.level) {
        showReward({ title: '여행 레벨 업!', lines: [`Lv.${prior.level} → Lv.${rank}`, ...unlocked], levelUp: true, kind: 'level' });
        stage.cheer(stage.frame().actors.map(a => a.id));
      } else if (unlocked.length) {
        showReward({ title: '배지 획득!', lines: unlocked, kind: 'badge' });
        stage.perform(stage.frame().actors.map(a => a.id), 'love');
      }
    }
    seen.current = { trip: trip.id, level: rank, badges: data.badges };
  }, [data, trip, me, stage, showReward]);
}
