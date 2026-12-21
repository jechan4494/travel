export type Status = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED' | 'SKIPPED';
export type Quest = {
  id: string; name: string; description: string; reward: number; priority: number;
  status: Status; revision: number; kind: 'MAIN' | 'SUB' | 'HIDDEN';
  due: string | null; saved_id: string | null;
  /** Free-form plan (202612180002); absent on older servers. */
  menu?: string | null; activity?: string | null; budget?: number | null; budget_currency?: string | null;
  /** Quest type and shared order (202612200001); absent before that migration. */
  category?: QuestType; position?: number | null;
};
export type QuestType = 'visit' | 'food' | 'photo' | 'shop' | 'experience' | 'free';
export type Category = 'food' | 'cafe' | 'sight' | 'shop' | 'other';
export type Saved = {
  id: string; label: string | null; favorite: boolean; google_id: string | null;
  name: string | null; category: Category; lat: number | null; lng: number | null;
  osm_ref: string | null; created_by: string | null;
};
export type Entry = { id: string; created_at: string; user_id: string };
export type Expense = Entry & {
  category: string; participants: string[]; amount: number; currency: string; rate: number; krw: number;
};
export type Item = {
  id: string; saved_id: string; day: string; starts: string; minutes: number; done: boolean; memo: string;
};
export type Photo = Entry & { path: string; cover: boolean; saved_id: string | null; experience_id?: string | null };
export type RecordKind = 'food' | 'sight' | 'shop' | 'other';
export type Experience = Entry & {
  saved_id: string | null; quest_id: string | null; kind: RecordKind; together: boolean;
  title: string | null; body: string | null; rating: number | null;
  amount: number | null; currency: string | null; visited_at: string;
  /** What we did and whether we want to come back (202612200001). */
  activity?: string | null; revisit?: boolean | null;
};
export type Hat = 'none' | 'cap' | 'ribbon' | 'flower' | 'beanie' | 'crown';
export type Avatar = { body: string; accent: string; hat: Hat; model?: 'boy' | 'girl' };
/** xp is per member (added by 202612180001); older snapshots omit it. */
export type Member = { user_id: string; nickname: string | null; avatar: Avatar | null; xp?: number };
export type Visit = Entry & { saved_id: string; memo: string; manual: boolean; simulated?: boolean };
export type Comment = Entry & { experience_id: string; body: string };
export type Snapshot = {
  members: Member[];
  quests: Quest[]; xp: number; badges: string[];
  places: Saved[]; visits: Visit[]; experiences: Experience[]; comments?: Comment[];
  items: Item[]; expenses: Expense[]; notes: (Entry & { body: string })[];
  photos: Photo[]; activity: (Entry & { action: string })[]; radius: number; budget: number;
  /** 3 once the journey migration is applied; older databases omit it. */
  schema?: number;
};
export type Operation = 'invite' | 'remove_member' | 'nickname' | 'options' | 'place' | 'visit'
  | 'quest_create' | 'quest_edit' | 'quest_delete' | 'quest_status' | 'schedule' | 'reorder'
  | 'item_done' | 'item_delete' | 'note' | 'note_delete' | 'photo' | 'expense' | 'expense_delete'
  | 'avatar' | 'spot' | 'spot_delete' | 'record' | 'record_edit' | 'record_delete' | 'comment' | 'quest_reorder';
export type Command = { request_id: string; operation: Operation; payload: Record<string, unknown> };
export type Outcome = { code?: string; delta?: number; replayed?: boolean; queued?: boolean; id?: string;
  /** visit: whether the database accepted it as a GPS-verified arrival (202612210001). */
  verified?: boolean };
/** A member's name: their trip nickname, else their character's name (찬이 or 혜지). */
export function member(data: Snapshot, id: string) {
  const index = data.members.findIndex(m => m.user_id === id);
  const m = data.members[index];
  if (m?.nickname) return m.nickname;
  if (!m) return id.slice(0, 8);
  const model = m.avatar?.model === 'boy' || m.avatar?.model === 'girl' ? m.avatar.model : index === 0 ? 'boy' : 'girl';
  return model === 'boy' ? '찬이' : '혜지';
}
export function placeName(data: Snapshot, id: string) {
  const index = data.places.findIndex(p => p.id === id);
  const place = data.places[index];
  return index < 0 ? '장소 없음' : place?.label || place?.name || '저장 장소 ' + (index + 1);
}
