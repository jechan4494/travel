import type { Book } from '@/features/tutorial/engine';

type Line = readonly [string, string, boolean?];
export function ago(at: number, now: number) {
  if (!at) return '아직 없음';
  const s = Math.max(0, Math.round((now - at) / 1000));
  return s < 60 ? `${s}초 전` : s < 3600 ? `${Math.floor(s / 60)}분 전` : `${Math.floor(s / 3600)}시간 전`;
}
const channels = { trip: '여행 채널', live: '위치 채널', inbox: '알림 채널' };
const states: Record<string, string> = { SUBSCRIBED: '구독 중', CLOSED: '닫힘', TIMED_OUT: '시간 초과', CHANNEL_ERROR: '오류' };
export const channelLine = (channel: keyof typeof channels, status?: string): Line =>
  [channels[channel], status ? states[status] ?? status : '구독 안 함', status ? status === 'SUBSCRIBED' || status === 'CLOSED' : undefined];
export function bookLines(book: Book): Line[] {
  const runs = Object.entries(book.runs);
  return runs.length ? runs.map(([id, run]) => [id + (book.active === id ? ' (화면에 있음)' : ''), `${run.status} · ${run.step}`]) : [['시작 전', '']];
}
