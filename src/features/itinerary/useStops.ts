import { useMemo } from 'react';
import type { Adventure } from '@/features/trips/useAdventure';
import type { DayMark, Item, StopState, Style } from '@/types/adventure';

export type Gps = { lat: number; lng: number; accuracy?: number };
export type Placing = { day: string; /** Right before what is left, or after that stop; else at the end. */ at?: 'next'; after?: string; /** Another visit on purpose. */ again?: boolean;
  starts?: string | null; minutes?: number | null; memo?: string; private?: boolean; travel?: Item['travel'] };

/** What one person does with the stops of a trip. The map, the itinerary and the destination card all go through here. */
export function useStops({ data, act, queue }: Pick<Adventure, 'data' | 'act' | 'queue'>) {
  /** False on a database from before 202701090001: one tick for everyone, no skipping, every stop has a time. */
  const on = !!data?.mine;
  /** Stops whose change is still only on this phone. */
  const waiting = useMemo(() => new Set((queue ?? []).filter(c => c.operation === 'stop' || c.operation === 'item_done').map(c => String(c.payload.id))), [queue]);
  return {
    on, waiting,
    set: (item: Pick<Item, 'id'>, status: StopState, gps?: Gps) => on
      ? act('stop', { id: item.id, status, ...(status === 'done' && { at: new Date().toISOString(), ...(gps && { gps }) }) })
      : act('item_done', { id: item.id, done: status === 'done' }),
    /** The same place twice on one day is only added when asked for (`again`); a second tap or a retry finds the first. */
    add: (saved: string, { day, again, starts, minutes, memo, ...rest }: Placing) => act('schedule', { day, saved_id: saved, once: !again, memo: memo ?? '',
      ...(starts && { starts }), ...(minutes && { minutes }), ...rest }),
    head: (id: string | null) => act('mine', { id }),
    style: (style: Style) => act('mine', { style }),
    mark: (day: string, mark: keyof DayMark | 'resumed') => act('mine', { day, mark }),
  };
}
