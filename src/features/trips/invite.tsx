import { useQueryClient } from '@tanstack/react-query';
import * as Linking from 'expo-linking';
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { useUser } from '@/features/auth/user';
import { notify } from '@/lib/dialog';
import { ApiError, api } from '@/services/api';
import { read, remember } from '@/services/offline';
import { useSelection } from '@/stores/selection';

const KEY = 'pending-invite';
export const validCode = (code: unknown): code is string => typeof code === 'string' && /^[a-f0-9]{20}$/i.test(code.trim());

/** A link the partner can open: the web address of this app, or the app's own scheme on a phone build. */
export function inviteLink(code: string) {
  if (Platform.OS === 'web' && typeof window !== 'undefined') return `${window.location.origin}/join?code=${code}`;
  return Linking.createURL('/join', { queryParams: { code } });
}

/** Keep an invite until the partner has signed up or logged in (survives the email-confirmation round trip). */
const listeners = new Set<() => void>();
export function holdInvite(code: string) {
  remember(KEY, code.trim().toLowerCase());
  for (const listener of listeners) listener();
}
export function pendingInvite() { const code = read<string>(KEY); return validCode(code) ? code : null; }
export function dropInvite() { remember(KEY, undefined); }

/** Once someone is logged in with a held invite, join that trip and open it. Mounted for signed-in users only. */
export function InviteJoiner() {
  const user = useUser();
  const client = useQueryClient();
  const select = useSelection(s => s.select);
  const running = useRef(false);
  // A link opened while already logged in: run as soon as the invite is held.
  const [held, setHeld] = useState(0);
  useEffect(() => {
    const listener = () => setHeld(n => n + 1);
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }, []);
  useEffect(() => {
    const code = pendingInvite();
    if (!user || !code || running.current) return;
    running.current = true;
    void (async () => {
      try {
        const trip = await api<string>('/join', { method: 'POST', body: { code } });
        dropInvite();
        select(user, trip);
        await client.invalidateQueries({ queryKey: ['trips', user] });
        notify('여행에 참여했어요', '이제 둘이 같은 지도와 퀘스트를 함께 써요.');
      } catch (error) {
        // Offline or the server asleep: keep the invite and try again next launch.
        if (error instanceof ApiError && (error.status === 0 || error.status >= 500)) return;
        dropInvite();
        // 409: this account is already in the trip (often the inviter testing their own link). The join is
        // rolled back, so the link itself stays valid for the partner.
        if (error instanceof ApiError && error.status === 409) notify('이미 이 여행에 참여 중이에요',
          '이 계정은 이미 이 여행의 멤버예요. 초대한 본인이 열어 본 거라면 괜찮아요. 링크는 그대로 살아 있으니 파트너에게 보내 주세요.');
        else notify('초대 링크를 쓸 수 없어요',
          '링크가 만료됐거나(24시간), 이미 사용됐거나, 초대한 사람이 새 링크를 만들어 이전 링크가 사라졌을 수 있어요. 새 초대 링크를 받아 주세요.');
      } finally {
        running.current = false;
      }
    })();
  }, [user, client, select, held]);
  return null;
}
