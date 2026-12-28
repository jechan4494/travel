// Where my position goes and what to do when it does not: one answer made of consent (the trip), GPS (this phone) and the
// connection, so nobody has to know that these are three things. Pure: Node's test runner loads it directly.
import type { GpsState } from './live';

export type LocationId = 'ended' | 'planning' | 'mine' | 'off' | 'hidden' | 'asking' | 'weak' | 'paused' | 'blocked' | 'offline' | 'sharing';
export type LocationFix = 'share' | 'gps' | 'help' | 'unhide';
export type MyLocation = { id: LocationId; tone: 'on' | 'wait' | 'problem' | 'off';
  /** A few words for the map. */ label: string; /** What it means. */ reason: string;
  /** The one thing that puts it right, if anything has to be. */ fix: { do: LocationFix; label: string } | null };

export function myLocation(now: { phase: string; mates: number; sharing: boolean; hidden: boolean; gps: GpsState; offline: boolean;
  accuracy: number | null }): MyLocation {
  const { gps, sharing } = now;
  const on = gps === 'on' || gps === 'weak' || gps === 'asking';
  if (now.phase === 'COMPLETED' || now.phase === 'CANCELLED')
    return { id: 'ended', tone: 'off', label: '위치 공유 끝', reason: '끝난 여행이라 위치를 공유하지 않아요.', fix: null };
  if (gps === 'denied') return { id: 'blocked', tone: 'problem', label: '위치 권한이 꺼져 있어요',
    reason: '휴대폰이 이 앱의 위치 사용을 막고 있어요. 설정에서 허용하면 바로 이어져요.', fix: { do: 'help', label: '켜는 방법 보기' } };
  if (gps === 'unavailable') return { id: 'blocked', tone: 'problem', label: '휴대폰 위치가 꺼져 있어요',
    reason: '휴대폰의 위치 서비스를 켜면 바로 이어져요.', fix: { do: 'help', label: '켜는 방법 보기' } };
  if (gps === 'insecure' || gps === 'unsupported') return { id: 'blocked', tone: 'problem', label: '위치를 쓸 수 없어요',
    reason: gps === 'insecure' ? '위치는 HTTPS 주소에서만 쓸 수 있어요.' : '이 브라우저는 위치 기능을 지원하지 않아요. 다른 브라우저로 열어 주세요.', fix: null };
  if (gps === 'asking') return { id: 'asking', tone: 'wait', label: '내 위치 찾는 중…', reason: '권한을 물으면 허용해 주세요. 잠시만 기다리면 돼요.', fix: null };
  if (gps === 'weak' || on && (now.accuracy ?? 0) > 100) return { id: 'weak', tone: 'wait', label: 'GPS 신호가 약해요',
    reason: '실내라면 창가나 밖으로 나가 보세요. 그동안은 마지막 위치가 보여요.', fix: null };
  if (now.phase === 'PLANNING') return on
    ? { id: 'mine', tone: 'on', label: '내 위치 표시 중', reason: '내 지도에만 보여요. 여행이 시작되면 메이트와 공유할 수 있어요.', fix: null }
    : { id: 'planning', tone: 'off', label: '위치 꺼짐', reason: '계획 중에는 위치가 필요 없어요. 여행이 시작되면 동의한 사람끼리만 보여요.', fix: null };
  if (!now.mates) return on
    ? { id: 'mine', tone: 'on', label: '내 위치 표시 중', reason: '퀘스트 장소에 도착하면 알려 줘요.', fix: null }
    : { id: 'off', tone: 'off', label: '내 위치 꺼짐', reason: '켜면 거리와 도착을 알려 줘요.', fix: { do: 'gps', label: '내 위치 켜기' } };
  if (now.hidden) return { id: 'hidden', tone: 'off', label: '잠시 숨기는 중', reason: '메이트에게 내 위치가 보이지 않아요.', fix: { do: 'unhide', label: '다시 보이기' } };
  if (!sharing) return { id: 'off', tone: 'off', label: '위치 공유 꺼짐',
    reason: '켜면 이 여행의 메이트에게만 내 위치가 보여요. 끄면 저장된 위치도 바로 지워져요.', fix: { do: 'share', label: '위치 공유 켜기' } };
  if (!on) return { id: 'paused', tone: 'problem', label: '내 위치를 보내지 않고 있어요',
    reason: '공유에는 동의했지만 이 휴대폰의 위치가 꺼져 있어요.', fix: { do: 'gps', label: '이어서 보내기' } };
  if (now.offline) return { id: 'offline', tone: 'wait', label: '연결을 기다리는 중', reason: '인터넷이 연결되면 자동으로 이어서 보내요. 메이트에게는 마지막 위치가 보여요.', fix: null };
  return { id: 'sharing', tone: 'on', label: '위치 공유 중', reason: '이 여행의 메이트에게만 실제 위치가 보여요.', fix: null };
}

export type MateLocation = { tone: 'live' | 'last' | 'none'; label: string };
const since = (seconds: number) => seconds < 5 ? '방금' : seconds < 60 ? `${seconds}초 전` : seconds < 3600 ? `${Math.floor(seconds / 60)}분 전`
  : seconds < 86400 ? `${Math.floor(seconds / 3600)}시간 전` : `${Math.floor(seconds / 86400)}일 전`;
/** A mate's position always with its age, so an old one never passes for a live one. */
export function mateLocation(mate: { heard: number | null; spotAt: string | null; together: boolean; sharing?: boolean }, now: number): MateLocation {
  if (mate.heard) return { tone: 'live', label: `실시간 · ${since(Math.max(0, Math.round((now - mate.heard) / 1000)))}` };
  if (mate.spotAt) return { tone: 'last', label: `마지막 위치 · ${since(Math.max(0, Math.round((now - Date.parse(mate.spotAt)) / 1000)))}` };
  if (mate.together) return { tone: 'none', label: '같이 있어요' };
  return { tone: 'none', label: mate.sharing ? '신호를 기다리는 중' : '위치 공유 안 함' };
}
