import { Redirect } from 'expo-router';
import type { ComponentType } from 'react';

// Left out of release bundles altogether: the condition is a constant there, so the file is never required.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const Diagnostics: ComponentType | null = __DEV__ ? require('@/features/dev/Diagnostics').Diagnostics : null;

/** Developer-only state of the connections: never in a release. */
export default function DevStatus() {
  return Diagnostics ? <Diagnostics /> : <Redirect href="/" />;
}
