import { Redirect } from 'expo-router';
import CharacterLab from '@/features/world/CharacterLab';

/** Developer-only animation lab: reachable by URL in development builds, never in a release. */
export default function DevCharacters() {
  if (!__DEV__) return <Redirect href="/" />;
  return <CharacterLab />;
}
