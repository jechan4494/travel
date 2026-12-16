import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/services/api';

export type Place = {
  id: string;
  displayName: { text: string };
  formattedAddress?: string;
  rating?: number;
  userRatingCount?: number;
  regularOpeningHours?: { weekdayDescriptions?: string[] };
  photos?: { name: string; authorAttributions: { displayName: string; uri?: string }[];
    googleMapsUri?: string }[];
  reviews?: { rating?: number; text?: { text?: string }; relativePublishTimeDescription?: string;
    authorAttribution?: { displayName?: string; uri?: string; photoUri?: string };
    googleMapsUri?: string }[];
  location: { latitude: number; longitude: number };
  attributions?: { provider: string; providerUri?: string }[];
};

export type PlaceRequest = { text: string } | { id: string; session?: string } | {
  center: Place['location'];
  category: 'restaurant' | 'store' | 'tourist_attraction';
};

export function usePlaces(trip: string, request: PlaceRequest | null) {
  const cache = useQueryClient();
  const queryKey = ['saved', trip];
  const path = '/trips/' + trip + '/places';
  const saved = useQuery({
    queryKey,
    queryFn: ({ signal }) => api<{ id: string; places: { google_id: string } }[]>(path, { signal }),
  });
  const search = useQuery({
    queryKey: ['google', trip, request],
    enabled: !!request,
    gcTime: 0, retry: false, refetchOnReconnect: false, refetchOnWindowFocus: false,
    queryFn: async ({ signal }) => {
      const data = await api<Place[]>('/places/search', { method: 'POST', body: request, signal });
      return data.filter(p => p.location && p.displayName?.text && p.id);
    },
  });
  const change = useMutation({
    mutationFn: async (google: string) => {
      const previous = saved.data?.find(s => s.places.google_id === google);
      if (previous) await api(path + '/' + previous.id, { method: 'DELETE' });
      else await api(path, { method: 'POST', body: { id: google } });
    },
    onSuccess: () => Promise.all([cache.invalidateQueries({ queryKey }),
      cache.invalidateQueries({ queryKey: ['adventure', trip] })]),
  });
  return { saved, search, change };
}
