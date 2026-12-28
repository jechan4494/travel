import { create } from 'zustand';

/** The day last looked at in the itinerary, per trip: the map numbers that day's stops. */
export const usePlanDay = create<{ trip: string; day: string } | null>()(() => null);
