import type { QueryClient } from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';
import { notify } from '@/lib/dialog';
import { ApiError, api } from '@/services/api';
import type { Item, Snapshot } from '@/types/adventure';

/** Marks a stop as booked or moves it to another day (202612290001). Shown at once, put back when it is refused. */
export async function planItem(client: QueryClient, trip: string, item: Item, change: { fixed?: boolean; day?: string }) {
  const key = ['adventure', trip];
  await client.cancelQueries({ queryKey: key });
  const before = client.getQueryData<Snapshot>(key);
  if (before) {
    const rest = before.items.filter(i => i.id !== item.id), changed = { ...item, ...change };
    client.setQueryData<Snapshot>(key, { ...before, items: change.day ? [...rest, changed] : before.items.map(i => i.id === item.id ? changed : i) });
  }
  try {
    await api('/trips/' + trip + '/items/' + item.id, { method: 'PUT', body: { request_id: randomUUID(), revision: item.revision ?? 1, ...change } });
    return true;
  } catch (error) {
    if (before) client.setQueryData(key, before);
    const conflict = error instanceof ApiError && error.status === 409;
    notify(conflict ? '다른 변경이 먼저 저장됐어요' : '저장하지 못했어요', conflict ? '최신 일정을 확인하고 다시 시도하세요.' : '일정은 그대로 있어요. 연결을 확인하고 다시 눌러 주세요.');
    return false;
  } finally { void client.invalidateQueries({ queryKey: key }); }
}
