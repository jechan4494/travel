import { Redirect } from 'expo-router';
import type { ComponentType } from 'react';

// Left out of release bundles altogether: the condition is a constant there, so the file is never required.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const EventLab: ComponentType | null = __DEV__ ? require('@/features/dev/EventLab').EventLab : null;

/** Developer-only: plays any event. Never in a release. */
export default function DevEvents() {
  return EventLab ? <EventLab /> : <Redirect href="/" />;
}
