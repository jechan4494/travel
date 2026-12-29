import { useEffect, useRef } from 'react';
import { level } from '@/features/gamification/rules';
import type { Trip } from '@/features/trips/model';
import type { Snapshot } from '@/types/adventure';
import { useReward } from './game';
import type { Stage } from './stage';

/**
 * Level-ups and badges, compared with what this screen saw last for the same trip, so opening or switching trips never
 * replays old ones. Everything else that happens on a trip is an event (features/events).
 */
export function useTripNotices(data: Snapshot | undefined, trip: Trip | undefined, me: string, stage: Stage) {
  const showReward = useReward(s => s.show);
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
