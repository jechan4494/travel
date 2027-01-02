import { create } from 'zustand';
import type { Band } from '@/features/itinerary/order';

/** What the map shows of the itinerary, per trip: the day last looked at (or every day) and a time of day. */
export const usePlanDay = create<{ trip: string; day: string | 'all'; band?: Band } | null>()(() => null);
