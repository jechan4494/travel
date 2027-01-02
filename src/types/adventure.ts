import type { Look } from '../features/character/look';
export type Status = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED' | 'SKIPPED';
export type Quest = {
  id: string; name: string; description: string; reward: number; priority: number;
  status: Status; revision: number; kind: 'MAIN' | 'SUB' | 'HIDDEN';
  due: string | null; saved_id: string | null;
  /** Free-form plan (202612180002); absent on older servers. */
  menu?: string | null; activity?: string | null; budget?: number | null; budget_currency?: string | null;
  /** Quest type and shared order (202612200001); absent before that migration. */
  category?: QuestType; position?: number | null;
  /** Shared quests (202612240001): who is asked, how it is proven, and whether everyone must finish. */
  created_by?: string | null; created_at?: string; audience?: Audience; assignees?: string[]; proof?: Proof; together?: boolean;
  /** Members who finished their own part, and everyone the quest waits for. */
  done_by?: string[]; crew?: string[];
  /** Made without a connection: still only on this phone (its id is the request's until it is saved). */
  waiting?: boolean;
};
export type Audience = 'me' | 'members' | 'all';
export type Proof = 'auto' | 'manual' | 'gps' | 'photo' | 'record';
export type QuestType = 'visit' | 'food' | 'photo' | 'shop' | 'experience' | 'free';
export type Category = 'food' | 'cafe' | 'sight' | 'shop' | 'stay' | 'transport' | 'other';
export type PlaceStatus = 'wish' | 'planned' | 'moving' | 'visited' | 'held';
export type Saved = {
  id: string; label: string | null; favorite: boolean; google_id: string | null;
  name: string | null; category: Category; lat: number | null; lng: number | null;
  osm_ref: string | null; created_by: string | null;
  /** Shared plan (202612240001); absent on older servers. */
  reason?: string | null; memo?: string | null; planned_day?: string | null; planned_time?: string | null;
  cost?: number | null; cost_currency?: string | null; status?: PlaceStatus; updated_by?: string | null;
  updated_at?: string; revision?: number; votes?: string[];
};
export type PlaceComment = Entry & { saved_id: string; body: string };
export type Entry = { id: string; created_at: string; user_id: string };
export type Expense = Entry & {
  category: string; participants: string[]; amount: number; currency: string; rate: number; krw: number;
};
export type Item = {
  id: string; saved_id: string; day: string;
  /** Null while the time or the length is not decided (202701090001). */
  starts: string | null; minutes: number | null;
  /** Mine: whether I cleared it. Before 202701090001 it was one tick for the whole trip. */
  done: boolean; memo: string;
  /** Mine too: cleared, skipped or still ahead, when I cleared it, and which mates cleared it (202701090001). */
  state?: StopState; done_at?: string | null; done_by?: string[];
  /** Set on a stop only I can see. */
  owner_id?: string | null;
  /** How we mean to get there. */
  travel?: 'walk' | 'transit' | 'car' | null;
  /** Who changed it last and its edit counter (202612240001). */
  updated_by?: string | null; updated_at?: string; revision?: number;
  /** Its time is booked, so it keeps its place (202612290001); absent before that migration. */
  fixed?: boolean;
};
export type StopState = 'open' | 'done' | 'skipped';
/** How I travel, where I am heading and what I have seen of each day. Nobody else's (202701090001). */
export type Style = 'plan' | 'free';
export type DayMark = { briefed: boolean; started: boolean; ended: boolean };
export type Mine = { style: Style | null; current: string | null; days: Record<string, DayMark> };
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
export type Avatar = { body: string; accent: string; hat: Hat; model?: 'boy' | 'girl'; look?: Look };
export type Relation = 'lover' | 'friend' | 'family' | 'other';
/** xp is per member (added by 202612180001); older snapshots omit it. */
export type Member = { user_id: string; nickname: string | null; avatar: Avatar | null; xp?: number;
  /** Account-level character, role, profile nickname, my label for them and whether they share now (202612240001). */
  look?: Look | null; role?: 'OWNER' | 'MEMBER'; profile_name?: string | null; relation?: Relation | null; sharing?: boolean;
  photo?: string | null };
export type TripPhase = 'PLANNING' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
export type LocationMe = { consent: boolean; hidden_until: string | null; background: boolean; record_route: boolean; sharing: boolean };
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
  /** 202612240001: trip status, my location settings and place comments. */
  trip?: { status: TripPhase; phase: TripPhase; relation: string | null; description: string | null; cover_path: string | null };
  me?: LocationMe;
  /** Absent before 202701090001: stops are then ticked for everyone and always have a time. */
  mine?: Mine;
  place_comments?: PlaceComment[];
};
export type Operation = 'invite' | 'remove_member' | 'nickname' | 'options' | 'place' | 'visit'
  | 'quest_create' | 'quest_edit' | 'quest_delete' | 'quest_status' | 'schedule' | 'reorder'
  | 'item_done' | 'item_delete' | 'note' | 'note_delete' | 'photo' | 'cover_clear' | 'expense' | 'expense_delete'
  | 'avatar' | 'spot' | 'spot_delete' | 'record' | 'record_edit' | 'record_delete' | 'comment' | 'quest_reorder'
  | 'place_plan' | 'vote' | 'place_comment' | 'place_comment_delete' | 'item_edit' | 'quest_done'
  | 'stop' | 'mine';
export type Command = { request_id: string; operation: Operation; payload: Record<string, unknown> };
export type Outcome = { code?: string; delta?: number; replayed?: boolean; queued?: boolean; id?: string;
  /** visit: whether the database accepted it as a GPS-verified arrival (202612210001). */
  verified?: boolean;
  /** schedule: the stop was already there. */
  existing?: boolean;
  /** quest_done: whether this part finished the whole quest. */
  completed?: boolean };
/** A member's name: their trip nickname, else their profile nickname, else a neutral label. */
export function member(data: Snapshot, id: string) {
  const index = data.members.findIndex(m => m.user_id === id);
  const m = data.members[index];
  if (m?.nickname) return m.nickname;
  if (m?.profile_name) return m.profile_name;
  return m ? '여행 메이트 ' + (index + 1) : '떠난 메이트';
}
export function placeName(data: Snapshot, id: string) {
  const index = data.places.findIndex(p => p.id === id);
  const place = data.places[index];
  return index < 0 ? '장소 없음' : place?.label || place?.name || '저장 장소 ' + (index + 1);
}
