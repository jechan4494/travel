export type Status = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED' | 'SKIPPED';
export type Quest = {
  id: string; name: string; description: string; reward: number; priority: number;
  status: Status; revision: number; kind: 'MAIN' | 'SUB' | 'HIDDEN';
  due: string | null; saved_id: string | null;
};
export type Saved = { id: string; label: string | null; favorite: boolean; google_id: string };
export type Entry = { id: string; created_at: string; user_id: string };
export type Expense = Entry & {
  category: string; participants: string[]; amount: number; currency: string; rate: number; krw: number;
};
export type Item = {
  id: string; saved_id: string; day: string; starts: string; minutes: number; done: boolean; memo: string;
};
export type Photo = Entry & { path: string; cover: boolean; saved_id: string | null };
export type Snapshot = {
  members: { user_id: string; nickname: string | null }[];
  quests: Quest[]; xp: number; badges: string[];
  places: Saved[]; visits: (Entry & { saved_id: string; memo: string; manual: boolean })[];
  items: Item[]; expenses: Expense[]; notes: (Entry & { body: string })[];
  photos: Photo[]; activity: (Entry & { action: string })[]; radius: number; budget: number;
};
export type Operation = 'invite' | 'remove_member' | 'nickname' | 'options' | 'place' | 'visit'
  | 'quest_create' | 'quest_edit' | 'quest_delete' | 'quest_status' | 'schedule' | 'reorder'
  | 'item_done' | 'item_delete' | 'note' | 'note_delete' | 'photo' | 'expense' | 'expense_delete';
export type Command = { request_id: string; operation: Operation; payload: Record<string, unknown> };
export type Outcome = { code?: string; delta?: number; replayed?: boolean; queued?: boolean };
export function member(data: Snapshot, id: string) {
  return data.members.find(m => m.user_id === id)?.nickname || id.slice(0, 8);
}
export function placeName(data: Snapshot, id: string) {
  const index = data.places.findIndex(p => p.id === id);
  return index < 0 ? '장소 없음' : data.places[index]?.label || '저장 장소 ' + (index + 1);
}
