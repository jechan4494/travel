// Browsers cannot share location in the background: the web app shares only while its page is open.
import type { BackgroundConfig, BackgroundState } from './background-policy';

export type { BackgroundConfig, BackgroundState } from './background-policy';
export const TASK = 'tripquest-background-location';
export function foregroundSent() { /* nothing to coordinate */ }
export async function stopBackground() { /* never started */ }
export function backgroundConfig(): BackgroundConfig | null { return null; }
export async function backgroundState(): Promise<BackgroundState> {
  return { supported: false, running: false, permission: 'denied', config: null };
}
export async function startBackground(_config: BackgroundConfig): Promise<'on' | 'denied' | 'background-denied' | 'unsupported'> {
  return 'unsupported';
}
export async function updateBackground(_changes: Partial<BackgroundConfig>) { /* never started */ }
