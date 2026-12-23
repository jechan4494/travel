begin;
-- Multiplayer layer. Extends what exists; nothing is dropped, reset or rewritten in place.
--  * Every account gets its own profile (nickname, gender, travel style), its own character and a friend code.
--    Nothing here assumes a "boy = me, girl = partner" pair any more: who is "me" is always auth.uid().
--  * Friends: requests, mutual friendships with a per-friend relation label, blocks. Friendship never grants
--    location access; only being a member of the same ACTIVE trip and opting in does.
--  * Trips: status (PLANNING/ACTIVE/COMPLETED/CANCELLED), relation, description, cover; member roles
--    (OWNER/MEMBER); direct invitations to friends; random invite codes with expiry, use limits and disabling.
--  * Notifications stored per user (read on next launch), pushed through Realtime and, for phones, Expo push.
--  * Location: per-trip consent, temporary hiding, optional route recording; removed with the membership.
--  * Shared planning: place plans (reason, date, time, cost, status), votes, comments, item edits with revisions.
--  * Shared quests: who should do a quest, how it is proven, and per-person completion with XP granted once.
-- All writes go through security definer functions below; tables stay closed to direct writes.

-- ---------------------------------------------------------------- helpers
create table public.rate_events(
 user_id uuid not null references auth.users on delete cascade,
 kind text not null check(length(kind) between 1 and 40),
 at timestamptz not null default now()
);
create index rate_events_lookup on public.rate_events(user_id,kind,at);
alter table public.rate_events enable row level security;
revoke all on public.rate_events from public,anon,authenticated;

-- Counts an attempt and refuses (HTTP 429) once the caller made `limit_count` attempts inside `window_size`.
-- Callers never raise after this succeeds, so failed lookups still count.
create function public.take_rate(kind text, limit_count int, window_size interval) returns void
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
 if me is null then raise insufficient_privilege; end if;
 delete from public.rate_events r where r.user_id=me and r.kind=take_rate.kind and r.at<now()-window_size;
 if (select count(*) from public.rate_events r where r.user_id=me and r.kind=take_rate.kind)>=limit_count then
   raise sqlstate 'PT429' using message='rate limited';
 end if;
 insert into public.rate_events(user_id,kind) values(me,take_rate.kind);
end $$;
revoke all on function public.take_rate(text,int,interval) from public,anon,authenticated;

-- Unambiguous code alphabet (no 0/O, 1/I/L).
create function public.random_code(size int) returns text language sql volatile set search_path='' as $$
 select string_agg(substr('23456789ABCDEFGHJKMNPQRSTUVWXYZ',1+floor(random()*31)::int,1),'') from generate_series(1,size)
$$;
revoke all on function public.random_code(int) from public,anon,authenticated;

-- Upper-case ASCII letters of a name (2..6), else a fallback: "Chan" -> CHAN, "찬이" -> fallback.
create function public.code_prefix(name text, fallback text) returns text language sql immutable set search_path='' as $$
 select case when length(regexp_replace(upper(coalesce(name,'')),'[^A-Z]','','g'))>=2
   then left(regexp_replace(upper(name),'[^A-Z]','','g'),6) else fallback end
$$;

-- ---------------------------------------------------------------- profiles and characters
alter table public.profiles
 add column if not exists gender text not null default 'none' check(gender in ('male','female','none')),
 add column if not exists travel_style text check(travel_style in ('couple','friends','family','solo','other')),
 add column if not exists photo_path text check(length(photo_path) between 1 and 200),
 add column if not exists onboarded_at timestamptz;
-- Every existing account gets a profile row (display_name stays the nickname).
insert into public.profiles(id) select id from auth.users on conflict do nothing;

create table public.character_items(
 slot text not null check(slot in ('base','hair','hairColor','skin','face','top','topColor','bottom','bottomColor',
   'shoes','hat','accessory','bag')),
 id text not null check(id ~ '^[a-z][a-z0-9-]{0,23}$'),
 label text not null check(length(label) between 1 and 20),
 value text check(value ~ '^#[0-9A-Fa-f]{6}$'),
 sort int not null default 0,
 created_at timestamptz not null default now(),
 primary key(slot,id)
);
alter table public.character_items enable row level security;
revoke all on public.character_items from public,anon,authenticated;
grant select on public.character_items to authenticated;
create policy read_items on public.character_items for select to authenticated using(true);
-- Keep in step with src/features/character/catalog.ts (tests/social.test.mjs compares them).
insert into public.character_items(slot,id,label,value,sort) values
 ('base','chibi','꾸미기 캐릭터',null,0),('base','boy','기본 캐릭터 A',null,1),('base','girl','기본 캐릭터 B',null,2),
 ('hair','short','짧은 머리',null,0),('hair','bob','단발',null,1),('hair','long','긴 머리',null,2),('hair','ponytail','포니테일',null,3),
 ('hair','curly','곱슬',null,4),('hair','buzz','삭발',null,5),('hair','bun','똥머리',null,6),('hair','twin','양갈래',null,7),
 ('hairColor','black','흑발','#2B2523',0),('hairColor','brown','갈색','#6B4532',1),('hairColor','choco','초코','#8B5A3C',2),
 ('hairColor','blonde','금발','#E8C170',3),('hairColor','pink','핑크','#F49AB0',4),('hairColor','mint','민트','#7FCDB8',5),
 ('hairColor','lavender','라벤더','#B59CE0',6),('hairColor','gray','은발','#A8A6AE',7),
 ('skin','porcelain','아주 밝은','#FFE7D9',0),('skin','light','밝은','#FAD4BC',1),('skin','tan','태닝','#E8B48F',2),
 ('skin','brown','갈색','#C68862',3),('skin','deep','짙은','#8D5A3B',4),
 ('face','smile','미소',null,0),('face','grin','활짝',null,1),('face','wink','윙크',null,2),('face','calm','차분',null,3),
 ('face','sleepy','졸림',null,4),('face','surprised','놀람',null,5),
 ('top','tee','티셔츠',null,0),('top','hoodie','후드',null,1),('top','shirt','셔츠',null,2),('top','sweater','스웨터',null,3),
 ('top','dress','원피스',null,4),('top','jacket','재킷',null,5),
 ('topColor','coral','코랄','#FF8A80',0),('topColor','mint','민트','#7FD1BE',1),('topColor','sky','하늘','#8EC5F0',2),
 ('topColor','butter','버터','#FFD97A',3),('topColor','lilac','라일락','#C3B1F0',4),('topColor','cream','크림','#FFF4DF',5),
 ('topColor','navy','네이비','#3D4A6B',6),('topColor','charcoal','차콜','#4A4A52',7),('topColor','pink','핑크','#FFB3C7',8),
 ('topColor','olive','올리브','#A3B86C',9),
 ('bottom','pants','바지',null,0),('bottom','shorts','반바지',null,1),('bottom','skirt','치마',null,2),('bottom','jeans','청바지',null,3),
 ('bottomColor','coral','코랄','#FF8A80',0),('bottomColor','mint','민트','#7FD1BE',1),('bottomColor','sky','하늘','#8EC5F0',2),
 ('bottomColor','butter','버터','#FFD97A',3),('bottomColor','lilac','라일락','#C3B1F0',4),('bottomColor','cream','크림','#FFF4DF',5),
 ('bottomColor','navy','네이비','#3D4A6B',6),('bottomColor','charcoal','차콜','#4A4A52',7),('bottomColor','pink','핑크','#FFB3C7',8),
 ('bottomColor','olive','올리브','#A3B86C',9),
 ('shoes','sneakers','운동화',null,0),('shoes','boots','부츠',null,1),('shoes','sandals','샌들',null,2),('shoes','loafers','로퍼',null,3),
 ('hat','none','없음',null,0),('hat','cap','캡모자',null,1),('hat','beanie','비니',null,2),('hat','ribbon','리본',null,3),
 ('hat','flower','꽃핀',null,4),('hat','crown','왕관',null,5),('hat','straw','밀짚모자',null,6),
 ('accessory','none','없음',null,0),('accessory','glasses','안경',null,1),('accessory','sunglasses','선글라스',null,2),
 ('accessory','blush','볼터치',null,3),('accessory','star','별 스티커',null,4),
 ('bag','none','없음',null,0),('bag','backpack','백팩',null,1),('bag','crossbody','크로스백',null,2),('bag','tote','에코백',null,3),
 ('bag','camera','카메라',null,4);

-- A look: { base, hair, hairColor, ..., accent: '#RRGGBB' }. Every slot value must be a catalogue item.
create function public.valid_look(look jsonb) returns boolean language plpgsql stable security definer set search_path='' as $$
declare k text; v jsonb;
begin
 if look is null or jsonb_typeof(look)<>'object' or pg_column_size(look)>1024 or not look ? 'base' then return false; end if;
 for k,v in select * from jsonb_each(look) loop
   if k='accent' then
     if jsonb_typeof(v)<>'string' or v#>>'{}' !~ '^#[0-9A-Fa-f]{6}$' then return false; end if;
   elsif jsonb_typeof(v)<>'string' or not exists(select from public.character_items where slot=k and id=v#>>'{}') then
     return false;
   end if;
 end loop;
 return true;
end $$;

create table public.user_characters(
 user_id uuid primary key references auth.users on delete cascade,
 look jsonb not null check(public.valid_look(look)),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.user_characters enable row level security;
revoke all on public.user_characters from public,anon,authenticated;
grant select on public.user_characters to authenticated;
create policy own_character on public.user_characters for select to authenticated using(user_id=(select auth.uid()));

-- Safe carry-over of the old per-trip picks: a person who chose the boy or girl sprite (or a name-tag colour)
-- on any trip keeps that look as their own character. People who never chose get nothing and pick in onboarding.
insert into public.user_characters(user_id,look)
select distinct on (m.user_id) m.user_id,
  jsonb_build_object('base',case when m.avatar->>'model' in ('boy','girl') then m.avatar->>'model' else 'chibi' end)
  || case when coalesce(m.avatar->>'accent','') ~ '^#[0-9A-Fa-f]{6}$' then jsonb_build_object('accent',m.avatar->>'accent') else '{}' end
from public.trip_members m where m.avatar is not null and exists(select from auth.users u where u.id=m.user_id)
order by m.user_id,m.created_at desc
on conflict do nothing;

-- ---------------------------------------------------------------- friends
create table public.friend_codes(
 user_id uuid primary key references auth.users on delete cascade,
 code text not null unique check(code ~ '^[A-Z]{2,6}-[2-9A-Z]{4}$'),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table public.friend_requests(
 id uuid primary key default gen_random_uuid(),
 from_user uuid not null references auth.users on delete cascade,
 to_user uuid not null references auth.users on delete cascade,
 relation text not null default 'friend' check(relation in ('lover','friend','family','other')),
 status text not null default 'pending' check(status in ('pending','accepted','declined','cancelled')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check(from_user<>to_user)
);
create unique index one_pending_request on public.friend_requests(least(from_user,to_user),greatest(from_user,to_user))
 where status='pending';
create index friend_requests_to on public.friend_requests(to_user,status);
create index friend_requests_from on public.friend_requests(from_user,status);
-- One row per direction, so each person labels the other freely (연인, 친구, 가족, 기타).
create table public.friendships(
 user_id uuid not null references auth.users on delete cascade,
 friend_id uuid not null references auth.users on delete cascade,
 relation text not null default 'friend' check(relation in ('lover','friend','family','other')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 primary key(user_id,friend_id),
 check(user_id<>friend_id)
);
create index friendships_friend on public.friendships(friend_id);
create table public.user_blocks(
 blocker uuid not null references auth.users on delete cascade,
 blocked uuid not null references auth.users on delete cascade,
 created_at timestamptz not null default now(),
 primary key(blocker,blocked),
 check(blocker<>blocked)
);
create index user_blocks_blocked on public.user_blocks(blocked);
create function public.blocked_between(a uuid, b uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.user_blocks where (blocker=a and blocked=b) or (blocker=b and blocked=a))
$$;
do $$
declare tab text;
begin
 foreach tab in array array['friend_codes','friend_requests','friendships','user_blocks'] loop
   execute format('alter table public.%I enable row level security',tab);
   execute format('revoke all on public.%I from public, anon, authenticated',tab);
   execute format('grant select on public.%I to authenticated',tab);
 end loop;
end $$;
create policy own_code on public.friend_codes for select to authenticated using(user_id=(select auth.uid()));
create policy party_requests on public.friend_requests for select to authenticated
 using(from_user=(select auth.uid()) or to_user=(select auth.uid()));
create policy own_friends on public.friendships for select to authenticated using(user_id=(select auth.uid()));
create policy own_blocks on public.user_blocks for select to authenticated using(blocker=(select auth.uid()));

create function public.issue_friend_code(target uuid) returns text language plpgsql security definer set search_path='' as $$
declare prefix text; candidate text;
begin
 prefix:=public.code_prefix((select display_name from public.profiles where id=target),'TRIP');
 loop
   candidate:=prefix||'-'||public.random_code(4);
   begin
     insert into public.friend_codes(user_id,code) values(target,candidate)
      on conflict(user_id) do update set code=excluded.code,updated_at=now();
     return candidate;
   exception when unique_violation then -- someone else holds it: try another
   end;
 end loop;
end $$;
revoke all on function public.issue_friend_code(uuid) from public,anon,authenticated;
select public.issue_friend_code(p.id) from public.profiles p where not exists(select from public.friend_codes c where c.user_id=p.id);

-- New accounts get a profile and a friend code right away.
create function public.new_account() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.profiles(id) values(new.id) on conflict do nothing;
 perform public.issue_friend_code(new.id);
 return new;
end $$;
revoke all on function public.new_account() from public,anon,authenticated;
create trigger new_account after insert on auth.users for each row execute function public.new_account();

-- What other people may see of a person: nickname, character and friend code. Never email, gender or location.
create function public.card(target uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('user_id',p.id,'nickname',coalesce(p.display_name,'여행자'),
   'look',(select look from public.user_characters c where c.user_id=p.id),
   'code',(select code from public.friend_codes f where f.user_id=p.id),'photo',p.photo_path)
 from public.profiles p where p.id=target
$$;
revoke all on function public.card(uuid) from public,anon,authenticated;

-- ---------------------------------------------------------------- notifications
create table public.notifications(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users on delete cascade,
 kind text not null check(kind in ('friend_request','friend_accepted','trip_invite','trip_joined','join_request',
   'place_added','schedule_changed','quest_created','quest_completed','trip_started','trip_ended')),
 actor_id uuid references auth.users on delete set null,
 trip_id uuid references public.trips on delete cascade,
 ref_id uuid,
 payload jsonb not null default '{}' check(jsonb_typeof(payload)='object' and pg_column_size(payload)<=2048),
 read_at timestamptz,
 pushed_at timestamptz,
 created_at timestamptz not null default now()
);
create index notifications_inbox on public.notifications(user_id,created_at desc);
create index notifications_unpushed on public.notifications(created_at) where pushed_at is null;
create table public.notification_settings(
 user_id uuid primary key references auth.users on delete cascade,
 muted text[] not null default '{}',
 push boolean not null default true,
 updated_at timestamptz not null default now()
);
create table public.push_tokens(
 token text primary key check(length(token) between 10 and 300),
 user_id uuid not null references auth.users on delete cascade,
 platform text not null check(platform in ('ios','android','web')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index push_tokens_user on public.push_tokens(user_id);
do $$
declare tab text;
begin
 foreach tab in array array['notifications','notification_settings','push_tokens'] loop
   execute format('alter table public.%I enable row level security',tab);
   execute format('revoke all on public.%I from public, anon, authenticated',tab);
 end loop;
end $$;
grant select on public.notifications,public.notification_settings to authenticated;
create policy own_notifications on public.notifications for select to authenticated using(user_id=(select auth.uid()));
create policy own_settings on public.notification_settings for select to authenticated using(user_id=(select auth.uid()));
do $$
begin
 if not exists(select from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='notifications') then
   alter publication supabase_realtime add table public.notifications;
 end if;
end $$;

-- Stores one notification unless the recipient muted that kind, is the actor, or blocks / is blocked by the actor.
-- schedule_changed is collapsed: one unread per actor and trip in ten minutes.
create function public.notify(recipient uuid, what text, actor uuid, trip uuid, ref uuid, data jsonb default '{}')
returns void language plpgsql security definer set search_path='' as $$
begin
 if recipient is null or recipient=actor or (actor is not null and public.blocked_between(recipient,actor)) then return; end if;
 if exists(select from public.notification_settings s where s.user_id=recipient and what=any(s.muted)) then return; end if;
 if what='schedule_changed' and exists(select from public.notifications n where n.user_id=recipient and n.kind=what
     and n.actor_id is not distinct from actor and n.trip_id is not distinct from trip and n.read_at is null
     and n.created_at>now()-interval '10 minutes') then return; end if;
 insert into public.notifications(user_id,kind,actor_id,trip_id,ref_id,payload) values(recipient,what,actor,trip,ref,coalesce(data,'{}'));
end $$;
revoke all on function public.notify(uuid,text,uuid,uuid,uuid,jsonb) from public,anon,authenticated;

create function public.notify_members(trip uuid, actor uuid, what text, ref uuid, data jsonb default '{}')
returns void language sql security definer set search_path='' as $$
 select public.notify(m.user_id,what,actor,trip,ref,data) from public.trip_members m where m.trip_id=trip and m.user_id<>actor
$$;
revoke all on function public.notify_members(uuid,uuid,text,uuid,jsonb) from public,anon,authenticated;

create function public.my_notifications(before timestamptz default null) returns jsonb language sql stable security definer
set search_path='' as $$
 select coalesce(jsonb_agg(x order by x.created_at desc),'[]') from (
  select n.id,n.kind,n.trip_id,n.ref_id,n.payload,n.read_at,n.created_at,
    case when n.actor_id is null then null else public.card(n.actor_id) end actor,
    (select name from public.trips t where t.id=n.trip_id) trip_name
  from public.notifications n where n.user_id=auth.uid() and (before is null or n.created_at<before)
  order by n.created_at desc limit 50) x
$$;
create function public.read_notifications(ids uuid[]) returns int language plpgsql security definer set search_path='' as $$
declare changed int;
begin
 update public.notifications set read_at=now() where user_id=auth.uid() and read_at is null and (ids is null or id=any(ids));
 get diagnostics changed=row_count;
 return changed;
end $$;
create function public.delete_notification(target uuid) returns void language sql security definer set search_path='' as $$
 delete from public.notifications where id=target and user_id=auth.uid()
$$;
create function public.notification_prefs(muted_kinds text[], push_on boolean) returns jsonb language plpgsql security definer
set search_path='' as $$
begin
 if auth.uid() is null then raise insufficient_privilege; end if;
 insert into public.notification_settings(user_id,muted,push) values(auth.uid(),coalesce(muted_kinds,'{}'),coalesce(push_on,true))
  on conflict(user_id) do update set muted=coalesce(muted_kinds,public.notification_settings.muted),
   push=coalesce(push_on,public.notification_settings.push),updated_at=now();
 return (select to_jsonb(s) from public.notification_settings s where s.user_id=auth.uid());
end $$;
create function public.register_push_token(token text, platform text) returns void language plpgsql security definer
set search_path='' as $$
begin
 if auth.uid() is null then raise insufficient_privilege; end if;
 -- A phone that switched accounts moves its token to the account now signed in.
 insert into public.push_tokens(token,user_id,platform) values(token,auth.uid(),platform)
  on conflict(token) do update set user_id=excluded.user_id,platform=excluded.platform,updated_at=now();
end $$;
create function public.drop_push_token(token text) returns void language sql security definer set search_path='' as $$
 delete from public.push_tokens p where p.token=drop_push_token.token and p.user_id=auth.uid()
$$;
-- FastAPI only (service role): take a batch of notifications to push, marking them so each is sent once.
create function public.claim_push(batch int default 100) returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 with picked as (
   select n.id from public.notifications n where n.pushed_at is null and n.created_at>now()-interval '1 day'
   order by n.created_at limit least(greatest(batch,1),500) for update skip locked),
 marked as (update public.notifications n set pushed_at=now() from picked where n.id=picked.id returning n.*)
 select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'kind',m.kind,'trip_id',m.trip_id,'ref_id',m.ref_id,'payload',m.payload,
   'actor',(select display_name from public.profiles p where p.id=m.actor_id),
   'trip',(select name from public.trips t where t.id=m.trip_id),
   'tokens',(select coalesce(jsonb_agg(t.token),'[]') from public.push_tokens t where t.user_id=m.user_id and t.platform<>'web'))),'[]')
 into result from marked m
 where coalesce((select push from public.notification_settings s where s.user_id=m.user_id),true);
 return result;
end $$;
-- An invalid token reported by Expo is removed (service role).
create function public.forget_push_token(token text) returns void language sql security definer set search_path='' as $$
 delete from public.push_tokens p where p.token=forget_push_token.token
$$;
revoke all on function public.my_notifications(timestamptz),public.read_notifications(uuid[]),public.delete_notification(uuid),
 public.notification_prefs(text[],boolean),public.register_push_token(text,text),public.drop_push_token(text),
 public.claim_push(int),public.forget_push_token(text) from public,anon;
grant execute on function public.my_notifications(timestamptz),public.read_notifications(uuid[]),public.delete_notification(uuid),
 public.notification_prefs(text[],boolean),public.register_push_token(text,text),public.drop_push_token(text) to authenticated;
revoke all on function public.claim_push(int),public.forget_push_token(text) from authenticated;
grant execute on function public.claim_push(int),public.forget_push_token(text) to service_role;

-- ---------------------------------------------------------------- profile and friend functions
create function public.my_profile() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
 if me is null then raise insufficient_privilege; end if;
 return (select jsonb_build_object('user_id',p.id,'nickname',p.display_name,'gender',p.gender,'travel_style',p.travel_style,
   'photo_path',p.photo_path,'onboarded',p.onboarded_at is not null,
   'look',(select look from public.user_characters c where c.user_id=me),
   'code',(select code from public.friend_codes f where f.user_id=me),
   'unread',(select count(*) from public.notifications n where n.user_id=me and n.read_at is null),
   'settings',coalesce((select jsonb_build_object('muted',s.muted,'push',s.push) from public.notification_settings s where s.user_id=me),
     '{"muted":[],"push":true}'::jsonb))
  from public.profiles p where p.id=me);
end $$;

-- Onboarding and 마이페이지: any subset of nickname, gender, travel_style, photo_path, look, onboarded.
create function public.save_profile(changes jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); nick text:=nullif(trim(changes->>'nickname'),'');
begin
 if me is null then raise insufficient_privilege; end if;
 if changes ? 'nickname' and (nick is null or length(nick)>20) then raise sqlstate 'PT422' using message='nickname'; end if;
 if changes ? 'look' and not public.valid_look(changes->'look') then raise sqlstate 'PT422' using message='look'; end if;
 -- A profile photo is a JPEG I uploaded into my own folder of the avatars bucket.
 if changes ? 'photo_path' and changes->>'photo_path' is not null and (split_part(changes->>'photo_path','/',1)<>me::text
    or not exists(select from storage.objects where bucket_id='avatars' and name=changes->>'photo_path')) then
   raise insufficient_privilege; end if;
 insert into public.profiles(id) values(me) on conflict do nothing;
 update public.profiles set
   display_name=case when changes ? 'nickname' then nick else display_name end,
   gender=coalesce(changes->>'gender',gender),
   travel_style=case when changes ? 'travel_style' then changes->>'travel_style' else travel_style end,
   photo_path=case when changes ? 'photo_path' then changes->>'photo_path' else photo_path end,
   onboarded_at=case when (changes->>'onboarded')::boolean then coalesce(onboarded_at,now()) else onboarded_at end,
   updated_at=now()
  where id=me;
 if changes ? 'look' then
   insert into public.user_characters(user_id,look) values(me,changes->'look')
    on conflict(user_id) do update set look=excluded.look,updated_at=now();
 end if;
 if not exists(select from public.friend_codes where user_id=me) then perform public.issue_friend_code(me); end if;
 return public.my_profile();
end $$;

create function public.rotate_friend_code() returns text language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise insufficient_privilege; end if;
 perform public.take_rate('rotate_code',5,interval '1 day');
 return public.issue_friend_code(auth.uid());
end $$;

-- Looks up a friend code. Rate limited; unknown, own and blocked codes all answer "not found".
create function public.find_friend(code text) returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); target uuid;
begin
 perform public.take_rate('find_friend',20,interval '10 minutes');
 select f.user_id into target from public.friend_codes f where f.code=upper(trim(find_friend.code));
 if target is null or target=me or public.blocked_between(me,target) then return jsonb_build_object('found',false); end if;
 return jsonb_build_object('found',true,'card',public.card(target),
   'friend',exists(select from public.friendships where user_id=me and friend_id=target),
   'pending',(select case when r.from_user=me then 'sent' else 'received' end from public.friend_requests r
     where r.status='pending' and ((r.from_user=me and r.to_user=target) or (r.from_user=target and r.to_user=me))));
end $$;

create function public.befriend(a uuid, b uuid, a_rel text, b_rel text) returns void language sql security definer set search_path='' as $$
 insert into public.friendships(user_id,friend_id,relation) values(a,b,a_rel),(b,a,b_rel) on conflict do nothing
$$;
revoke all on function public.befriend(uuid,uuid,text,text) from public,anon,authenticated;

create function public.request_friend(target uuid, relation text) returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); reverse_id uuid; created uuid;
begin
 if me is null then raise insufficient_privilege; end if;
 if target=me then raise sqlstate 'PT422' using message='self'; end if;
 if not exists(select from auth.users where id=target) or public.blocked_between(me,target) then
   raise sqlstate 'PT404' using message='not found'; end if;
 perform public.take_rate('friend_request',30,interval '1 hour');
 -- Two people asking each other at the same moment: serialise on the pair, so the second one accepts the first.
 perform pg_advisory_xact_lock(hashtextextended(least(me,target)::text||greatest(me,target)::text,0));
 -- Checked after the lock: a request racing the one that just made us friends must see that friendship.
 if exists(select from public.friendships where user_id=me and friend_id=target) then
   raise sqlstate 'PT409' using message='already friends'; end if;
 -- They already asked me: asking back accepts.
 select id into reverse_id from public.friend_requests where from_user=target and to_user=me and status='pending' for update;
 if reverse_id is not null then
   update public.friend_requests set status='accepted',updated_at=now() where id=reverse_id;
   perform public.befriend(me,target,coalesce(relation,'friend'),(select r.relation from public.friend_requests r where r.id=reverse_id));
   perform public.notify(target,'friend_accepted',me,null,reverse_id);
   return jsonb_build_object('status','accepted','id',reverse_id);
 end if;
 if exists(select from public.friend_requests where from_user=me and to_user=target and status='pending') then
   raise sqlstate 'PT409' using message='already requested'; end if;
 insert into public.friend_requests(from_user,to_user,relation) values(me,target,coalesce(relation,'friend')) returning id into created;
 perform public.notify(target,'friend_request',me,null,created);
 return jsonb_build_object('status','pending','id',created);
end $$;

create function public.answer_friend(request uuid, accept boolean, relation text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r public.friend_requests;
begin
 select * into r from public.friend_requests where id=request and to_user=auth.uid() and status='pending' for update;
 if not found then raise sqlstate 'PT409' using message='no such request'; end if;
 update public.friend_requests set status=case when accept then 'accepted' else 'declined' end,updated_at=now() where id=request;
 if accept then
   perform public.befriend(r.to_user,r.from_user,coalesce(relation,r.relation),r.relation);
   perform public.notify(r.from_user,'friend_accepted',r.to_user,null,request);
 end if;
 update public.notifications set read_at=coalesce(read_at,now()) where user_id=r.to_user and kind='friend_request' and ref_id=request;
 return jsonb_build_object('accepted',accept);
end $$;

create function public.cancel_friend(request uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 update public.friend_requests set status='cancelled',updated_at=now() where id=request and from_user=auth.uid() and status='pending';
 if not found then raise sqlstate 'PT409' using message='no such request'; end if;
 delete from public.notifications where kind='friend_request' and ref_id=request;
end $$;

create function public.unfriend(target uuid) returns void language sql security definer set search_path='' as $$
 delete from public.friendships where (user_id=auth.uid() and friend_id=target) or (user_id=target and friend_id=auth.uid())
$$;

create function public.label_friend(target uuid, relation text) returns void language plpgsql security definer set search_path='' as $$
begin
 update public.friendships set relation=label_friend.relation,updated_at=now() where user_id=auth.uid() and friend_id=target;
 if not found then raise sqlstate 'PT404' using message='not a friend'; end if;
end $$;

create function public.block_user(target uuid) returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
 if me is null or target=me then raise sqlstate 'PT422' using message='self'; end if;
 insert into public.user_blocks(blocker,blocked) values(me,target) on conflict do nothing;
 delete from public.friendships where (user_id=me and friend_id=target) or (user_id=target and friend_id=me);
 update public.friend_requests set status='cancelled',updated_at=now() where status='pending'
  and ((from_user=me and to_user=target) or (from_user=target and to_user=me));
 update public.trip_invitations set status='cancelled',responded_at=now() where status='pending'
  and ((inviter=me and invitee=target) or (inviter=target and invitee=me));
 delete from public.notifications where user_id=me and actor_id=target;
end $$;
create function public.unblock_user(target uuid) returns void language sql security definer set search_path='' as $$
 delete from public.user_blocks where blocker=auth.uid() and blocked=target
$$;

-- ---------------------------------------------------------------- trips: status, roles, invitations, codes
alter table public.trips
 add column if not exists status text not null default 'PLANNING' check(status in ('PLANNING','ACTIVE','COMPLETED','CANCELLED')),
 add column if not exists relation text check(relation in ('couple','friends','family','solo','other')),
 add column if not exists description text check(length(description)<=500),
 add column if not exists cover_path text check(length(cover_path) between 1 and 200);
-- The cover is set through trip_action('photo', cover) so it always points at an uploaded photo of this trip.
grant insert(relation,description), update(relation,description) on public.trips to authenticated;
alter table public.trip_members add column if not exists role text not null default 'MEMBER' check(role in ('OWNER','MEMBER'));
update public.trip_members m set role='OWNER' from public.trips t where t.id=m.trip_id and t.owner_id=m.user_id;

create or replace function public.add_owner() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.trip_members(trip_id,user_id,role) values(new.id,new.owner_id,'OWNER');
  return new;
end $$;

-- What the trip is now. The stored status is the owner's word; dates move PLANNING to ACTIVE and past trips to COMPLETED.
create function public.trip_phase(t public.trips) returns text language sql stable set search_path='' as $$
 select case when t.status in ('COMPLETED','CANCELLED') then t.status
   when (now() at time zone t.timezone)::date>t.end_date then 'COMPLETED'
   when t.status='ACTIVE' or (now() at time zone t.timezone)::date>=t.start_date then 'ACTIVE'
   else 'PLANNING' end
$$;
create function public.trip_phase_of(target uuid) returns text language sql stable security definer set search_path='' as $$
 select public.trip_phase(t) from public.trips t where t.id=target
$$;
revoke all on function public.trip_phase_of(uuid) from public,anon,authenticated;

create table public.trip_invitations(
 id uuid primary key default gen_random_uuid(),
 trip_id uuid not null references public.trips on delete cascade,
 inviter uuid not null references auth.users on delete cascade,
 invitee uuid not null references auth.users on delete cascade,
 status text not null default 'pending' check(status in ('pending','accepted','declined','cancelled')),
 created_at timestamptz not null default now(),
 responded_at timestamptz,
 check(inviter<>invitee)
);
create unique index one_pending_invitation on public.trip_invitations(trip_id,invitee) where status='pending';
create index trip_invitations_invitee on public.trip_invitations(invitee,status);
create table public.trip_invite_codes(
 id uuid primary key default gen_random_uuid(),
 trip_id uuid not null references public.trips on delete cascade,
 code_hash bytea not null unique,
 prefix text not null check(prefix ~ '^[A-Z]{2,6}$'),
 created_by uuid not null references auth.users on delete cascade,
 expires_at timestamptz not null,
 max_uses int not null check(max_uses between 1 and 50),
 uses int not null default 0 check(uses>=0),
 needs_approval boolean not null default true,
 disabled_at timestamptz,
 created_at timestamptz not null default now()
);
create index trip_codes_trip on public.trip_invite_codes(trip_id);
do $$
declare tab text;
begin
 foreach tab in array array['trip_invitations','trip_invite_codes'] loop
   execute format('alter table public.%I enable row level security',tab);
   execute format('revoke all on public.%I from public, anon, authenticated',tab);
 end loop;
end $$;
grant select on public.trip_invitations to authenticated;
create policy party_invitations on public.trip_invitations for select to authenticated
 using(inviter=(select auth.uid()) or invitee=(select auth.uid()));

-- The minimum someone invited (not yet a member) may see of a trip.
create function public.trip_preview(target uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('trip_id',t.id,'name',t.name,'country',t.country,'city',t.city,'start_date',t.start_date,
   'end_date',t.end_date,'relation',t.relation,'cover_path',t.cover_path,'status',public.trip_phase(t),
   'owner',public.card(t.owner_id),
   'members',(select coalesce(jsonb_agg(public.card(m.user_id) order by m.created_at),'[]') from public.trip_members m where m.trip_id=t.id))
 from public.trips t where t.id=target
$$;
revoke all on function public.trip_preview(uuid) from public,anon,authenticated;

create function public.add_member(target uuid, person uuid) returns boolean language plpgsql security definer set search_path='' as $$
begin
 insert into public.trip_members(trip_id,user_id,role) values(target,person,'MEMBER') on conflict do nothing;
 if not found then return false; end if;
 delete from public.join_requests where trip_id=target and user_id=person;
 update public.trip_invitations set status='accepted',responded_at=now() where trip_id=target and invitee=person and status='pending';
 insert into public.trip_activity values(gen_random_uuid(),target,person,'join',clock_timestamp());
 perform public.notify_members(target,person,'trip_joined',target,'{}');
 return true;
end $$;
revoke all on function public.add_member(uuid,uuid) from public,anon,authenticated;

-- Owner invites friends from the friend list (several at once). Returns how many were invited.
create function public.invite_friends(target uuid, people uuid[]) returns int language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); person uuid; created uuid; n int:=0; t public.trips;
begin
 select * into t from public.trips where id=target;
 if not found or t.owner_id is distinct from me then raise insufficient_privilege; end if;
 if public.trip_phase(t) in ('COMPLETED','CANCELLED') then raise sqlstate 'PT409' using message='trip closed'; end if;
 if coalesce(array_length(people,1),0)>20 then raise sqlstate 'PT422' using message='too many'; end if;
 foreach person in array coalesce(people,'{}') loop
   continue when not exists(select from public.friendships where user_id=me and friend_id=person)
     or public.blocked_between(me,person)
     or exists(select from public.trip_members where trip_id=target and user_id=person)
     or exists(select from public.trip_invitations where trip_id=target and invitee=person and status='pending');
   insert into public.trip_invitations(trip_id,inviter,invitee) values(target,me,person) returning id into created;
   perform public.notify(person,'trip_invite',me,target,created,jsonb_build_object('name',t.name));
   n:=n+1;
 end loop;
 return n;
end $$;

create function public.my_invitations() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'created_at',i.created_at,'inviter',public.card(i.inviter),
   'trip',public.trip_preview(i.trip_id)) order by i.created_at desc),'[]')
 from public.trip_invitations i where i.invitee=auth.uid() and i.status='pending'
$$;

create function public.invitation(target uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare i public.trip_invitations;
begin
 select * into i from public.trip_invitations where id=target and invitee=auth.uid();
 if not found then raise sqlstate 'PT404' using message='not found'; end if;
 return jsonb_build_object('id',i.id,'status',i.status,'inviter',public.card(i.inviter),'trip',public.trip_preview(i.trip_id));
end $$;

create function public.answer_invitation(target uuid, accept boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare i public.trip_invitations;
begin
 select * into i from public.trip_invitations where id=target and invitee=auth.uid() and status='pending' for update;
 if not found then raise sqlstate 'PT409' using message='no such invitation'; end if;
 if accept and public.trip_phase_of(i.trip_id) in ('COMPLETED','CANCELLED') then raise sqlstate 'PT409' using message='trip closed'; end if;
 update public.trip_invitations set status=case when accept then 'accepted' else 'declined' end,responded_at=now() where id=target;
 update public.notifications set read_at=coalesce(read_at,now()) where user_id=i.invitee and kind='trip_invite' and ref_id=target;
 if accept then perform public.add_member(i.trip_id,i.invitee); end if;
 return jsonb_build_object('accepted',accept,'trip_id',i.trip_id);
end $$;

create function public.cancel_invitation(target uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 update public.trip_invitations i set status='cancelled',responded_at=now() where i.id=target and i.status='pending'
  and exists(select from public.trips t where t.id=i.trip_id and t.owner_id=auth.uid());
 if not found then raise sqlstate 'PT409' using message='no such invitation'; end if;
 delete from public.notifications where kind='trip_invite' and ref_id=target;
end $$;

-- Owner: a new random code such as OSAKA-X7K29P. Any earlier active code stops working. Only the hash is kept.
create function public.make_trip_code(target uuid, hours int default 72, max_uses int default 10, approval boolean default true)
returns jsonb language plpgsql security definer set search_path='' as $$
declare t public.trips; prefix text; code text; expires timestamptz;
begin
 select * into t from public.trips where id=target;
 if not found or t.owner_id is distinct from auth.uid() then raise insufficient_privilege; end if;
 if hours not between 1 and 720 or max_uses not between 1 and 50 then raise sqlstate 'PT422' using message='limits'; end if;
 perform public.take_rate('trip_code',20,interval '1 hour');
 update public.trip_invite_codes set disabled_at=now() where trip_id=target and disabled_at is null;
 prefix:=public.code_prefix(t.city,'TRIP');
 expires:=now()+make_interval(hours=>hours);
 loop
   code:=prefix||'-'||public.random_code(6);
   begin
     insert into public.trip_invite_codes(trip_id,code_hash,prefix,created_by,expires_at,max_uses,needs_approval)
      values(target,sha256(convert_to(code,'UTF8')),prefix,auth.uid(),expires,max_uses,coalesce(approval,true));
     exit;
   exception when unique_violation then
   end;
 end loop;
 return jsonb_build_object('code',code,'expires_at',expires,'max_uses',max_uses,'approval',coalesce(approval,true));
end $$;

create function public.trip_code_status(target uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select from public.trips where id=target and owner_id=auth.uid()) then raise insufficient_privilege; end if;
 return (select jsonb_build_object('prefix',c.prefix,'expires_at',c.expires_at,'uses',c.uses,'max_uses',c.max_uses,
   'approval',c.needs_approval) from public.trip_invite_codes c
  where c.trip_id=target and c.disabled_at is null and c.expires_at>now() and c.uses<c.max_uses order by c.created_at desc limit 1);
end $$;

create function public.disable_trip_code(target uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from public.trips where id=target and owner_id=auth.uid()) then raise insufficient_privilege; end if;
 update public.trip_invite_codes set disabled_at=now() where trip_id=target and disabled_at is null;
end $$;

create function public.live_code(code text) returns public.trip_invite_codes language sql stable security definer set search_path='' as $$
 select * from public.trip_invite_codes c where c.code_hash=sha256(convert_to(upper(trim(code)),'UTF8'))
  and c.disabled_at is null and c.expires_at>now() and c.uses<c.max_uses
$$;
revoke all on function public.live_code(text) from public,anon,authenticated;

-- Anyone signed in may look at what a code opens (rate limited); a dead code answers found=false.
create function public.preview_trip_code(code text) returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.trip_invite_codes;
begin
 perform public.take_rate('trip_code_lookup',15,interval '10 minutes');
 c:=public.live_code(code);
 if c.id is null or public.trip_phase_of(c.trip_id) in ('COMPLETED','CANCELLED')
   or public.blocked_between(auth.uid(),(select owner_id from public.trips where id=c.trip_id)) then
   return jsonb_build_object('found',false); end if;
 return jsonb_build_object('found',true,'approval',c.needs_approval,
   'member',exists(select from public.trip_members where trip_id=c.trip_id and user_id=auth.uid()),
   'trip',public.trip_preview(c.trip_id));
end $$;

-- Accepting a code: joins at once, or files a join request when the owner asked to approve each person.
create function public.join_trip_code(code text) returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); c public.trip_invite_codes; t public.trips;
begin
 perform public.take_rate('trip_code_lookup',15,interval '10 minutes');
 c:=public.live_code(code);
 if c.id is null then return jsonb_build_object('joined',false,'reason','invalid'); end if;
 select * into t from public.trips where id=c.trip_id for update;
 if public.trip_phase(t) in ('COMPLETED','CANCELLED') or public.blocked_between(me,t.owner_id) then
   return jsonb_build_object('joined',false,'reason','invalid'); end if;
 if exists(select from public.trip_members where trip_id=t.id and user_id=me) then
   return jsonb_build_object('joined',true,'trip_id',t.id,'already',true); end if;
 if c.needs_approval and exists(select from public.join_requests where trip_id=t.id and user_id=me) then
   return jsonb_build_object('joined',false,'pending',true,'trip_id',t.id,'name',t.name); end if;
 if c.needs_approval and (select count(*) from public.join_requests where trip_id=t.id)>=10 then
   raise sqlstate 'PT429' using message='too many requests'; end if;
 -- Take one use under the row lock, re-checking expiry, limit and disabling: two people joining at once with
 -- the last use cannot both get in (live_code above read the row before the trip lock).
 update public.trip_invite_codes set uses=uses+1
  where id=c.id and disabled_at is null and expires_at>now() and uses<max_uses;
 if not found then return jsonb_build_object('joined',false,'reason','invalid'); end if;
 if c.needs_approval then
   insert into public.join_requests(trip_id,user_id,email) values(t.id,me,null);
   perform public.notify(t.owner_id,'join_request',me,t.id,t.id,jsonb_build_object('name',t.name));
   return jsonb_build_object('joined',false,'pending',true,'trip_id',t.id,'name',t.name);
 end if;
 perform public.add_member(t.id,me);
 return jsonb_build_object('joined',true,'trip_id',t.id,'name',t.name);
end $$;

-- The approval flow of 202612220001, now via add_member (role, activity, notifications).
create or replace function public.answer_join(target uuid, requester uuid, accept boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare t public.trips;
begin
 select * into t from public.trips where id=target for update;
 if not found or t.owner_id is distinct from auth.uid() then raise insufficient_privilege; end if;
 delete from public.join_requests where trip_id=target and user_id=requester;
 if not found then raise sqlstate 'PT409' using message='no such request'; end if;
 update public.notifications set read_at=coalesce(read_at,now()) where user_id=t.owner_id and kind='join_request'
  and trip_id=target and actor_id=requester;
 if accept then
   perform public.add_member(target,requester);
   delete from public.trip_invites where trip_id=target;
 end if;
 return jsonb_build_object('accepted',accept);
end $$;

-- Owner: start now, end, cancel or reopen planning. Ending or cancelling stops every location share.
create function public.set_trip_status(target uuid, next text) returns jsonb language plpgsql security definer set search_path='' as $$
declare t public.trips;
begin
 select * into t from public.trips where id=target for update;
 if not found or t.owner_id is distinct from auth.uid() then raise insufficient_privilege; end if;
 if next not in ('PLANNING','ACTIVE','COMPLETED','CANCELLED') then raise sqlstate 'PT422' using message='status'; end if;
 update public.trips set status=next where id=target;
 if next in ('COMPLETED','CANCELLED') then
   delete from public.member_locations where trip_id=target;
   update public.location_settings set consent=false,updated_at=now() where trip_id=target;
   update public.trip_invite_codes set disabled_at=now() where trip_id=target and disabled_at is null;
   update public.trip_invitations set status='cancelled',responded_at=now() where trip_id=target and status='pending';
 end if;
 if next='ACTIVE' and t.status<>'ACTIVE' then perform public.notify_members(target,auth.uid(),'trip_started',target,jsonb_build_object('name',t.name)); end if;
 if next in ('COMPLETED','CANCELLED') and t.status not in ('COMPLETED','CANCELLED') then
   perform public.notify_members(target,auth.uid(),'trip_ended',target,jsonb_build_object('name',t.name,'status',next)); end if;
 return jsonb_build_object('status',next,'phase',public.trip_phase_of(target));
end $$;

-- A member leaves (the owner deletes the trip instead). Location, consent and route go with the membership.
create function public.leave_trip(target uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if exists(select from public.trips where id=target and owner_id=auth.uid()) then raise sqlstate 'PT409' using message='owner'; end if;
 delete from public.trip_members where trip_id=target and user_id=auth.uid();
 if not found then raise sqlstate 'PT404' using message='not a member'; end if;
 insert into public.trip_activity values(gen_random_uuid(),target,auth.uid(),'leave',clock_timestamp());
end $$;

-- ---------------------------------------------------------------- location consent, last location, route
create table public.location_settings(
 trip_id uuid not null, user_id uuid not null,
 consent boolean not null default false,
 consented_at timestamptz,
 hidden_until timestamptz,
 background boolean not null default false,
 record_route boolean not null default false,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 primary key(trip_id,user_id),
 foreign key(trip_id,user_id) references public.trip_members(trip_id,user_id) on delete cascade
);
create table public.route_points(
 id bigint generated always as identity primary key,
 trip_id uuid not null, user_id uuid not null,
 lat double precision not null check(lat between -90 and 90),
 lng double precision not null check(lng between -180 and 180),
 at timestamptz not null default now(),
 foreign key(trip_id,user_id) references public.trip_members(trip_id,user_id) on delete cascade
);
create index route_points_member on public.route_points(trip_id,user_id,at);
-- Last locations of people who are no longer members are removed; from now on they go with the membership.
delete from public.member_locations l where not exists(select from public.trip_members m where m.trip_id=l.trip_id and m.user_id=l.user_id);
alter table public.member_locations add constraint member_locations_member
 foreign key(trip_id,user_id) references public.trip_members(trip_id,user_id) on delete cascade;
-- Consent is not inherited from 202612230001: that switch said nothing about trip phases, hiding, route recording
-- or background updates. Everyone is asked again; until then their old last location stays stored but is never
-- shown (member_locations lists only people sharing now) and is deleted when they answer.
do $$
declare tab text;
begin
 foreach tab in array array['location_settings','route_points'] loop
   execute format('alter table public.%I enable row level security',tab);
   execute format('revoke all on public.%I from public, anon, authenticated',tab);
 end loop;
end $$;

create function public.sharing_now(target uuid, person uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.location_settings s where s.trip_id=target and s.user_id=person and s.consent
   and (s.hidden_until is null or s.hidden_until<now())) and public.trip_phase_of(target)='ACTIVE'
$$;
revoke all on function public.sharing_now(uuid,uuid) from public,anon,authenticated;

create function public.location_prefs(target uuid, changes jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); hide int:=(changes->>'hide_minutes')::int;
begin
 if not exists(select from public.trip_members where trip_id=target and user_id=me) then raise insufficient_privilege; end if;
 if hide is not null and hide not between 0 and 1440 then raise sqlstate 'PT422' using message='hide'; end if;
 insert into public.location_settings(trip_id,user_id) values(target,me) on conflict do nothing;
 update public.location_settings set
   consent=coalesce((changes->>'consent')::boolean,consent),
   consented_at=case when (changes->>'consent')::boolean and not consent then now() else consented_at end,
   hidden_until=case when hide is null then hidden_until when hide=0 then null else now()+make_interval(mins=>hide) end,
   background=coalesce((changes->>'background')::boolean,background),
   record_route=coalesce((changes->>'record_route')::boolean,record_route),
   updated_at=now()
  where trip_id=target and user_id=me;
 -- Stopping, or hiding for a while, removes my last location at once; stopping route recording deletes the route.
 if not public.sharing_now(target,me) then delete from public.member_locations where trip_id=target and user_id=me; end if;
 -- Background updates need their own consent on top of sharing; withdrawing sharing withdraws it too.
 if (changes->>'background')::boolean and not (select consent from public.location_settings where trip_id=target and user_id=me) then
   raise sqlstate 'PT422' using message='consent first'; end if;
 if (changes->>'consent')::boolean is false then
   update public.location_settings set background=false where trip_id=target and user_id=me; end if;
 if (changes->>'record_route')::boolean is false or (changes->>'consent')::boolean is false then
   delete from public.route_points where trip_id=target and user_id=me; end if;
 return (select jsonb_build_object('consent',s.consent,'hidden_until',s.hidden_until,'background',s.background,
   'record_route',s.record_route,'sharing',public.sharing_now(target,me),'phase',public.trip_phase_of(target))
   from public.location_settings s where s.trip_id=target and s.user_id=me);
end $$;

-- Only while the trip is ACTIVE, I consented and I am not hiding. Otherwise refused (403) and nothing is stored.
create or replace function public.share_location(target uuid, lat double precision, lng double precision, accuracy real)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from public.trip_members where trip_id=target and user_id=auth.uid())
    or not public.sharing_now(target,auth.uid()) then raise insufficient_privilege; end if;
 insert into public.member_locations(trip_id,user_id,lat,lng,accuracy,at) values(target,auth.uid(),lat,lng,accuracy,now())
  on conflict(trip_id,user_id) do update set lat=excluded.lat,lng=excluded.lng,accuracy=excluded.accuracy,at=now();
 -- The route is kept only for people who asked for it, at most one point per 20 seconds.
 if exists(select from public.location_settings s where s.trip_id=target and s.user_id=auth.uid() and s.record_route)
    and not exists(select from public.route_points r where r.trip_id=target and r.user_id=auth.uid() and r.at>now()-interval '20 seconds')
    and (accuracy is null or accuracy<=100) then
   insert into public.route_points(trip_id,user_id,lat,lng) values(target,auth.uid(),lat,lng);
 end if;
end $$;

create or replace function public.member_locations(target uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select from public.trip_members where trip_id=target and user_id=auth.uid()) then raise insufficient_privilege; end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('user_id',l.user_id,'lat',l.lat,'lng',l.lng,'accuracy',l.accuracy,'at',l.at)),'[]'::jsonb)
  from public.member_locations l
  where l.trip_id=target and l.user_id<>auth.uid() and public.sharing_now(target,l.user_id));
end $$;

create function public.my_route(target uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select from public.trip_members where trip_id=target and user_id=auth.uid()) then raise insufficient_privilege; end if;
 return (select coalesce(jsonb_agg(jsonb_build_array(r.lng,r.lat) order by r.at),'[]') from public.route_points r
  where r.trip_id=target and r.user_id=auth.uid());
end $$;

-- Live positions travel on the private Realtime topic trip:<id>. Members only, and only while the trip is not
-- completed or cancelled; a removed member loses the topic when their membership row goes.
do $$
begin
 if exists(select from pg_catalog.pg_tables where schemaname='realtime' and tablename='messages') then
   drop policy if exists trip_live_receive on realtime.messages;
   drop policy if exists trip_live_send on realtime.messages;
   execute $p$create policy trip_live_receive on realtime.messages for select to authenticated using(
     realtime.topic() like 'trip:%' and exists(select from public.trip_members m join public.trips t on t.id=m.trip_id
       where m.user_id=(select auth.uid()) and m.trip_id::text=split_part(realtime.topic(),':',2)
         and t.status not in ('COMPLETED','CANCELLED')))$p$;
   execute $p$create policy trip_live_send on realtime.messages for insert to authenticated with check(
     realtime.topic() like 'trip:%' and exists(select from public.trip_members m join public.trips t on t.id=m.trip_id
       where m.user_id=(select auth.uid()) and m.trip_id::text=split_part(realtime.topic(),':',2)
         and t.status not in ('COMPLETED','CANCELLED')))$p$;
 end if;
end $$;

-- ---------------------------------------------------------------- shared planning
alter table public.saved_places drop constraint saved_places_category_check,
 add constraint saved_places_category_check check(category in ('food','cafe','sight','shop','stay','transport','other')),
 add column if not exists reason text check(length(reason)<=300),
 add column if not exists memo text check(length(memo)<=1000),
 add column if not exists planned_day date,
 add column if not exists planned_time time,
 add column if not exists cost numeric(15,3) check(cost>=0 and cost<1000000000000),
 add column if not exists cost_currency text check(cost_currency ~ '^[A-Z]{3}$'),
 add column if not exists status text not null default 'wish' check(status in ('wish','planned','moving','visited','held')),
 add column if not exists updated_by uuid references auth.users on delete set null,
 add column if not exists updated_at timestamptz not null default now(),
 add column if not exists revision int not null default 1,
 add constraint saved_cost_pair check((cost is null)=(cost_currency is null));
create table public.place_votes(
 trip_id uuid not null, saved_id uuid not null,
 user_id uuid not null references auth.users on delete cascade,
 created_at timestamptz not null default now(),
 primary key(saved_id,user_id),
 foreign key(trip_id,saved_id) references public.saved_places(trip_id,id) on delete cascade
);
create index place_votes_trip on public.place_votes(trip_id);
create table public.place_comments(
 id uuid primary key default gen_random_uuid(),
 trip_id uuid not null, saved_id uuid not null,
 user_id uuid not null references auth.users on delete cascade,
 body text not null check(length(trim(body)) between 1 and 500),
 created_at timestamptz not null default now(),
 foreign key(trip_id,saved_id) references public.saved_places(trip_id,id) on delete cascade
);
create index place_comments_trip on public.place_comments(trip_id,created_at);
alter table public.itinerary_items
 add column if not exists updated_by uuid references auth.users on delete set null,
 add column if not exists updated_at timestamptz not null default now(),
 add column if not exists revision int not null default 1;
do $$
declare tab text;
begin
 foreach tab in array array['place_votes','place_comments'] loop
   execute format('alter table public.%I enable row level security',tab);
   execute format('revoke all on public.%I from public, anon, authenticated',tab);
 end loop;
end $$;

-- ---------------------------------------------------------------- shared quests
alter table public.quests
 add column if not exists created_by uuid references auth.users on delete set null,
 add column if not exists audience text not null default 'all' check(audience in ('me','members','all')),
 add column if not exists assignees uuid[] not null default '{}' check(cardinality(assignees)<=50),
 add column if not exists proof text not null default 'auto' check(proof in ('auto','manual','gps','photo','record')),
 add column if not exists together boolean not null default false;
create table public.quest_participants(
 id uuid primary key default gen_random_uuid(),
 trip_id uuid not null, quest_id uuid not null, user_id uuid not null,
 done_at timestamptz,
 created_at timestamptz not null default now(),
 unique(quest_id,user_id),
 foreign key(trip_id,quest_id) references public.quests(trip_id,id) on delete cascade,
 foreign key(trip_id,user_id) references public.trip_members(trip_id,user_id) on delete cascade
);
create index quest_participants_trip on public.quest_participants(trip_id);
alter table public.quest_participants enable row level security;
revoke all on public.quest_participants from public,anon,authenticated;
alter table public.xp_transactions add column if not exists participant_id uuid unique references public.quest_participants on delete set null,
 drop constraint xp_source,
 add constraint xp_source check(num_nonnulls(completion_id,checkin_id,participant_id)<=1);

-- Who is asked to do a quest.
create function public.assigned(q public.quests, person uuid) returns boolean language sql stable set search_path='' as $$
 select case q.audience when 'me' then q.created_by is null or q.created_by=person
   when 'members' then person=any(q.assignees) else true end
$$;
-- Everyone a together-quest waits for.
create function public.quest_crew(q public.quests) returns uuid[] language sql stable security definer set search_path='' as $$
 select coalesce(array_agg(m.user_id),'{}') from public.trip_members m where m.trip_id=q.trip_id and public.assigned(q,m.user_id)
$$;
revoke all on function public.assigned(public.quests,uuid),public.quest_crew(public.quests) from public,anon,authenticated;

-- Whether `person` has met the quest's proof. 'auto' keeps the rules of 202612210001 (anyone's arrival, any photo).
create function public.proven(q public.quests, person uuid, personal boolean) returns text language plpgsql stable security definer
set search_path='' as $$
declare located boolean:=q.saved_id is not null and exists(select from public.saved_places s where s.trip_id=q.trip_id
  and s.id=q.saved_id and s.lat is not null);
begin
 if q.proof='manual' then return null; end if;
 if (q.proof='gps' or (q.proof='auto' and located)) and located and not exists(select from public.checkins c
     where c.trip_id=q.trip_id and c.saved_id=q.saved_id and not c.manual and not c.simulated and (not personal or c.user_id=person)) then
   return 'arrival required'; end if;
 if q.proof='gps' and not located then return null; end if;
 if (q.proof='photo' or (q.proof='auto' and q.category in ('photo','food'))) and not exists(select from public.travel_photos p
     join public.experiences e on e.id=p.experience_id where p.trip_id=q.trip_id and e.quest_id=q.id and (not personal or p.user_id=person)) then
   return 'photo required'; end if;
 if q.proof='record' and not exists(select from public.experiences e where e.trip_id=q.trip_id and e.quest_id=q.id
     and (not personal or e.user_id=person)) then return 'record required'; end if;
 return null;
end $$;
revoke all on function public.proven(public.quests,uuid,boolean) from public,anon,authenticated;

-- ---------------------------------------------------------------- trip_action (adds the operations above)
create or replace function public.trip_action(target uuid, request_id uuid, operation text, payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=auth.uid(); t public.trips; owner boolean; q public.quests; completion uuid;
 item uuid:=(payload->>'id')::uuid; place uuid:=(payload->>'saved_id')::uuid;
 planned date:=(payload->>'day')::date; itinerary uuid; invite text; new_status text;
 result jsonb:='{}'; recipients uuid[]; path_value text; is_cover boolean; created uuid; visit uuid;
 is_simulated boolean:=coalesce((payload->>'simulated')::boolean,false);
 spot public.saved_places; is_manual boolean; awarded uuid; problem text; part public.quest_participants;
 crew uuid[]; target_kind text:=coalesce(payload->>'target','all');
 people uuid[]:=coalesce((select array_agg(v::uuid) from jsonb_array_elements_text(coalesce(payload->'assignees','[]')) v),'{}');
begin
 select * into t from public.trips where id=target for update;
 if not found or not exists(select 1 from public.trip_members where trip_id=target and user_id=actor)
 then raise insufficient_privilege; end if;
 owner:=actor=t.owner_id;
 if exists(select from public.trip_activity where id=request_id and user_id=actor and trip_id=target and action=operation)
 then return '{"replayed":true}'::jsonb; end if;
 if planned is not null and planned not between t.start_date and t.end_date then raise sqlstate 'PT422'; end if;
 if operation in ('invite','remove_member','options') and not owner then raise insufficient_privilege; end if;
 if operation in ('quest_create','quest_edit') then
   if target_kind not in ('me','members','all') or (target_kind='members' and cardinality(people)=0)
      or exists(select from unnest(people) p where not exists(select from public.trip_members m where m.trip_id=target and m.user_id=p))
   then raise sqlstate 'PT422' using message='assignees'; end if;
 end if;

 case operation
 when 'invite' then
   invite:=substr(replace(gen_random_uuid()::text,'-',''),1,20);
   delete from public.trip_invites where trip_id=target;
   insert into public.trip_invites(trip_id,code_hash) values(target,sha256(convert_to(invite,'UTF8')));
   result:=jsonb_build_object('code',invite);
 when 'remove_member' then
   delete from public.trip_members where trip_id=target and user_id=item and item<>actor;
   if not found then raise sqlstate 'PT409'; end if;
 when 'nickname' then
   update public.trip_members set nickname=trim(payload->>'name') where trip_id=target and user_id=actor;
 when 'avatar' then
   update public.trip_members set avatar=payload->'avatar' where trip_id=target and user_id=actor;
 when 'options' then
   insert into public.trip_options(trip_id,radius,budget)
    values(target,coalesce((payload->>'radius')::int,100),coalesce((payload->>'budget')::bigint,0))
    on conflict(trip_id) do update set radius=coalesce((payload->>'radius')::int,public.trip_options.radius),
      budget=coalesce((payload->>'budget')::bigint,public.trip_options.budget);
 when 'spot' then
   insert into public.saved_places(trip_id,name,category,lat,lng,osm_ref,created_by,updated_by,reason,favorite)
    values(target,trim(payload->>'name'),payload->>'category',(payload->>'lat')::float8,(payload->>'lng')::float8,
     nullif(payload->>'osm_ref',''),actor,actor,nullif(trim(payload->>'reason'),''),coalesce((payload->>'favorite')::boolean,false))
    on conflict(trip_id,osm_ref) where osm_ref is not null do nothing returning id into created;
   if created is null then
     select id into created from public.saved_places where trip_id=target and osm_ref=payload->>'osm_ref';
   else
     perform public.notify_members(target,actor,'place_added',created,jsonb_build_object('name',trim(payload->>'name'),
       'category',payload->>'category'));
   end if;
   result:=jsonb_build_object('id',created);
 when 'spot_delete' then
   delete from public.saved_places where trip_id=target and id=item and (owner or created_by=actor);
   if not found then raise insufficient_privilege; end if;
 when 'place' then
   update public.saved_places set label=nullif(trim(payload->>'label'),''),
     favorite=coalesce((payload->>'favorite')::boolean,favorite),
     category=coalesce(payload->>'category',category),updated_by=actor,updated_at=now(),revision=revision+1
    where trip_id=target and id=item;
   if not found then raise sqlstate 'PT409'; end if;
 when 'place_plan' then
   -- Any member edits a place's plan; a stale revision is a conflict, so two phones never overwrite each other.
   update public.saved_places set
     reason=case when payload ? 'reason' then nullif(trim(payload->>'reason'),'') else reason end,
     memo=case when payload ? 'memo' then nullif(payload->>'memo','') else memo end,
     planned_day=case when payload ? 'planned_day' then (payload->>'planned_day')::date else planned_day end,
     planned_time=case when payload ? 'planned_time' then (payload->>'planned_time')::time else planned_time end,
     cost=case when payload ? 'cost' then (payload->>'cost')::numeric else cost end,
     cost_currency=case when payload ? 'cost' then payload->>'cost_currency' else cost_currency end,
     status=coalesce(payload->>'status',status),
     category=coalesce(payload->>'category',category),
     label=case when payload ? 'label' then nullif(trim(payload->>'label'),'') else label end,
     updated_by=actor,updated_at=now(),revision=revision+1
    where trip_id=target and id=item and revision=(payload->>'revision')::int;
   if not found then raise sqlstate 'PT409'; end if;
   if (payload->>'planned_day')::date not between t.start_date and t.end_date then raise sqlstate 'PT422'; end if;
   if payload ? 'planned_day' or payload ? 'planned_time' then
     perform public.notify_members(target,actor,'schedule_changed',item,jsonb_build_object('name',
       (select coalesce(label,name) from public.saved_places where id=item)));
   end if;
 when 'vote' then
   if (payload->>'on')::boolean then
     insert into public.place_votes(trip_id,saved_id,user_id) values(target,place,actor) on conflict do nothing;
   else
     delete from public.place_votes where saved_id=place and user_id=actor;
   end if;
 when 'place_comment' then
   insert into public.place_comments(trip_id,saved_id,user_id,body) values(target,place,actor,trim(payload->>'body'))
    returning id into created;
   result:=jsonb_build_object('id',created);
 when 'place_comment_delete' then
   delete from public.place_comments where trip_id=target and id=item and (owner or user_id=actor);
   if not found then raise insufficient_privilege; end if;
 when 'visit' then
   select * into spot from public.saved_places where trip_id=target and id=place;
   is_manual:=not is_simulated and not coalesce(public.within_radius(spot,payload->'gps',
     coalesce((select radius from public.trip_options where trip_id=target),100)),false);
   if is_simulated then is_manual:=true; end if;
   insert into public.checkins(trip_id,saved_id,user_id,manual,memo,simulated)
     values(target,place,actor,is_manual,payload->>'memo',is_simulated)
     on conflict(trip_id,saved_id,user_id) do update
       set manual=public.checkins.manual and excluded.manual, simulated=public.checkins.simulated and excluded.simulated
       where (public.checkins.simulated and not excluded.simulated) or (public.checkins.manual and not excluded.manual)
     returning id into visit;
   if visit is null then raise sqlstate 'PT409'; end if;
   result:=jsonb_build_object('verified',not is_manual);
   if not is_simulated then
     update public.saved_places set status='visited',updated_at=now(),revision=revision+1 where id=place and status<>'visited';
     insert into public.xp_transactions(trip_id,user_id,checkin_id,delta) values(target,actor,visit,30)
       on conflict(checkin_id) do nothing returning id into awarded;
     if awarded is not null then result:=result||jsonb_build_object('delta',30); end if;
   end if;
 when 'record' then
   insert into public.experiences(trip_id,user_id,saved_id,quest_id,kind,together,title,body,rating,amount,currency,visited_at,
     activity,revisit)
    values(target,actor,place,(payload->>'quest_id')::uuid,payload->>'kind',(payload->>'together')::boolean,
     nullif(trim(payload->>'title'),''),nullif(payload->>'body',''),(payload->>'rating')::smallint,
     (payload->>'amount')::numeric,payload->>'currency',coalesce((payload->>'visited_at')::timestamptz,now()),
     nullif(trim(payload->>'activity'),''),(payload->>'revisit')::boolean)
    returning id into created;
   result:=jsonb_build_object('id',created);
   if place is not null then
     insert into public.checkins(trip_id,saved_id,user_id,manual,memo,simulated)
      values(target,place,actor,coalesce((payload->>'manual')::boolean,true),null,is_simulated)
      on conflict do nothing returning id into visit;
     if visit is not null and not is_simulated then
       insert into public.xp_transactions(trip_id,user_id,checkin_id,delta) values(target,actor,visit,30);
       result:=result||jsonb_build_object('delta',30);
     end if;
   end if;
 when 'record_edit' then
   update public.experiences set kind=payload->>'kind',together=(payload->>'together')::boolean,
     title=nullif(trim(payload->>'title'),''),body=nullif(payload->>'body',''),rating=(payload->>'rating')::smallint,
     amount=(payload->>'amount')::numeric,currency=payload->>'currency',
     visited_at=coalesce((payload->>'visited_at')::timestamptz,visited_at),
     activity=nullif(trim(payload->>'activity'),''),revisit=(payload->>'revisit')::boolean,updated_at=now()
    where trip_id=target and id=item and (owner or user_id=actor or together);
   if not found then raise insufficient_privilege; end if;
 when 'comment' then
   if nullif(trim(payload->>'body'),'') is null then
     delete from public.experience_comments
      where trip_id=target and experience_id=(payload->>'experience_id')::uuid and user_id=actor;
   else
     insert into public.experience_comments(trip_id,experience_id,user_id,body)
      values(target,(payload->>'experience_id')::uuid,actor,trim(payload->>'body'))
      on conflict(experience_id,user_id) do update set body=excluded.body,updated_at=now();
   end if;
 when 'record_delete' then
   delete from public.experiences where trip_id=target and id=item and (owner or user_id=actor or together);
   if not found then raise insufficient_privilege; end if;
 when 'quest_create' then
   insert into public.quests(trip_id,name,description,kind,priority,due,reward,saved_id,menu,activity,budget,budget_currency,
     category,position,created_by,audience,assignees,proof,together)
    values(target,trim(payload->>'name'),payload->>'description',payload->>'kind',(payload->>'priority')::int,
     planned,(payload->>'reward')::int,place,nullif(trim(payload->>'menu'),''),nullif(trim(payload->>'activity'),''),
     (payload->>'budget')::numeric,payload->>'budget_currency',coalesce(payload->>'category','free'),
     (select coalesce(max(position),0)+1 from public.quests where trip_id=target),actor,target_kind,
     case when target_kind='members' then people else '{}' end,coalesce(payload->>'proof','auto'),
     coalesce((payload->>'together')::boolean,false)) returning id into created;
   result:=jsonb_build_object('id',created);
   perform public.notify_members(target,actor,'quest_created',created,jsonb_build_object('name',trim(payload->>'name')));
 when 'quest_edit','quest_delete','quest_status' then
   select * into q from public.quests where trip_id=target and id=item for update;
   if not found or q.revision is distinct from (payload->>'revision')::int then raise sqlstate 'PT409'; end if;
   if operation='quest_status' then
     new_status:=payload->>'status';
     if new_status=q.status then raise sqlstate 'PT409'; end if;
     if new_status='COMPLETED' then
       -- A together quest completes when everyone asked has done their part (quest_done).
       if q.together then raise sqlstate 'PT422' using message='parts required'; end if;
       if not public.assigned(q,actor) then raise sqlstate 'PT422' using message='not assigned'; end if;
       problem:=public.proven(q,actor,false);
       if problem is not null then raise sqlstate 'PT422' using message=problem; end if;
       insert into public.quest_completions(trip_id,quest_id,user_id) values(target,item,actor) returning id into completion;
       insert into public.xp_transactions(trip_id,user_id,completion_id,delta) values(target,actor,completion,q.reward);
       result:=jsonb_build_object('delta',q.reward);
       perform public.notify_members(target,actor,'quest_completed',item,jsonb_build_object('name',q.name));
     elsif q.status='COMPLETED' then
       update public.quest_completions set reversed_at=now()
        where trip_id=target and quest_id=item and reversed_at is null returning id into completion;
       -- Together quests paid each person for their part; undoing the shared completion takes nothing back.
       if not q.together then
         insert into public.xp_transactions(trip_id,user_id,completion_id,delta) values(target,actor,completion,-q.reward);
         result:=jsonb_build_object('delta',-q.reward);
       end if;
     end if;
     update public.quests set status=new_status,revision=revision+1,updated_at=now() where id=item;
   elsif q.status='COMPLETED' then raise sqlstate 'PT409';
   elsif operation='quest_delete' then
     delete from public.quests where id=item;
   else
     update public.quests set name=trim(payload->>'name'),description=payload->>'description',kind=payload->>'kind',
      priority=(payload->>'priority')::int,due=planned,reward=(payload->>'reward')::int,saved_id=place,
      menu=nullif(trim(payload->>'menu'),''),activity=nullif(trim(payload->>'activity'),''),
      budget=(payload->>'budget')::numeric,budget_currency=payload->>'budget_currency',
      category=coalesce(payload->>'category',category),
      audience=target_kind,assignees=case when target_kind='members' then people else '{}' end,
      proof=coalesce(payload->>'proof',proof),together=coalesce((payload->>'together')::boolean,together),
      revision=revision+1,updated_at=now() where id=item;
   end if;
 when 'quest_done' then
   -- My own part of a quest: proven by me, XP once per person, and the quest completes when the whole crew is done.
   select * into q from public.quests where trip_id=target and id=item for update;
   if not found or q.status in ('COMPLETED','SKIPPED') then raise sqlstate 'PT409'; end if;
   if not public.assigned(q,actor) then raise sqlstate 'PT422' using message='not assigned'; end if;
   problem:=public.proven(q,actor,true);
   if problem is not null then raise sqlstate 'PT422' using message=problem; end if;
   insert into public.quest_participants(trip_id,quest_id,user_id,done_at) values(target,item,actor,now())
    on conflict(quest_id,user_id) do update set done_at=now() where public.quest_participants.done_at is null
    returning * into part;
   if part.id is null then raise sqlstate 'PT409' using message='already done'; end if;
   insert into public.xp_transactions(trip_id,user_id,participant_id,delta) values(target,actor,part.id,q.reward)
    on conflict(participant_id) do nothing returning id into awarded;
   if awarded is not null then result:=jsonb_build_object('delta',q.reward); end if;
   crew:=public.quest_crew(q);
   if not exists(select from unnest(crew) c where not exists(select from public.quest_participants p
       where p.quest_id=item and p.user_id=c and p.done_at is not null)) then
     insert into public.quest_completions(trip_id,quest_id,user_id) values(target,item,actor);
     update public.quests set status='COMPLETED',revision=revision+1,updated_at=now() where id=item;
     result:=result||jsonb_build_object('completed',true);
     perform public.notify_members(target,actor,'quest_completed',item,jsonb_build_object('name',q.name,'together',true));
   else
     if q.status='NOT_STARTED' then update public.quests set status='IN_PROGRESS',revision=revision+1,updated_at=now() where id=item; end if;
     result:=result||jsonb_build_object('completed',false);
     perform public.notify_members(target,actor,'quest_completed',item,jsonb_build_object('name',q.name,'part',true));
   end if;
 when 'quest_reorder' then
   if (select array_agg(id order by position nulls last,priority desc,created_at) from public.quests where trip_id=target)
     is distinct from array(select jsonb_array_elements_text(payload->'before')::uuid)
     or (select array_agg(id order by id) from public.quests where trip_id=target)
     is distinct from array(select v::uuid from jsonb_array_elements_text(payload->'ids') v order by v::uuid)
     then raise sqlstate 'PT409'; end if;
   update public.quests qq set position=p.n,revision=qq.revision+1,updated_at=now()
     from jsonb_array_elements_text(payload->'ids') with ordinality p(v,n)
     where qq.trip_id=target and qq.id=p.v::uuid and qq.position is distinct from p.n;
 when 'schedule' then
   insert into public.itineraries(trip_id,day) values(target,planned) on conflict do nothing;
   select id into itinerary from public.itineraries where trip_id=target and day=planned;
   insert into public.itinerary_items(trip_id,itinerary_id,saved_id,position,starts,minutes,memo,updated_by)
     values(target,itinerary,place,(select coalesce(max(position),0)+1 from public.itinerary_items where itinerary_id=itinerary),
     (payload->>'starts')::time,(payload->>'minutes')::int,payload->>'memo',actor) returning id into created;
   update public.saved_places set status='planned',planned_day=coalesce(planned_day,planned),updated_at=now(),revision=revision+1
    where id=place and status='wish';
   result:=jsonb_build_object('id',created);
 when 'reorder' then
   select id into itinerary from public.itineraries where trip_id=target and day=planned;
   if itinerary is null or (select array_agg(id order by position) from public.itinerary_items where itinerary_id=itinerary)
     is distinct from array(select jsonb_array_elements_text(payload->'before')::uuid)
     or (select array_agg(id order by id) from public.itinerary_items where itinerary_id=itinerary)
     is distinct from array(select v::uuid from jsonb_array_elements_text(payload->'ids') v order by v::uuid)
     then raise sqlstate 'PT409'; end if;
   update public.itinerary_items i set position=p.n,updated_by=actor,updated_at=now(),revision=i.revision+1 from
     jsonb_array_elements_text(payload->'ids') with ordinality p(v,n)
     where i.itinerary_id=itinerary and i.id=p.v::uuid and i.position is distinct from p.n;
 when 'item_edit' then
   update public.itinerary_items set starts=coalesce((payload->>'starts')::time,starts),
     minutes=coalesce((payload->>'minutes')::int,minutes),memo=case when payload ? 'memo' then payload->>'memo' else memo end,
     updated_by=actor,updated_at=now(),revision=revision+1
    where trip_id=target and id=item and revision=(payload->>'revision')::int;
   if not found then raise sqlstate 'PT409'; end if;
 when 'item_done' then
   update public.itinerary_items set done=(payload->>'done')::boolean,updated_by=actor,updated_at=now(),revision=revision+1
    where trip_id=target and id=item;
   if not found then raise sqlstate 'PT409'; end if;
 when 'item_delete' then
   delete from public.itinerary_items where trip_id=target and id=item;
   if not found then raise sqlstate 'PT409'; end if;
 when 'note' then
   insert into public.travel_notes(trip_id,user_id,body) values(target,actor,payload->>'body');
 when 'note_delete' then
   delete from public.travel_notes where trip_id=target and id=item and (owner or user_id=actor);
   if not found then raise insufficient_privilege; end if;
 when 'cover_clear' then
   if not owner then raise insufficient_privilege; end if;
   update public.travel_photos set cover=false where trip_id=target and cover;
   update public.trips set cover_path=null where id=target;
 when 'photo' then
   path_value:=payload->>'path';
   is_cover:=(payload->>'cover')::boolean;
   if is_cover and not owner then raise insufficient_privilege; end if;
   if split_part(path_value,'/',1)<>target::text or split_part(path_value,'/',2)<>actor::text
      or not exists(select from storage.objects where bucket_id='trip-photos' and name=path_value)
      then raise insufficient_privilege; end if;
   if is_cover then
     update public.travel_photos set cover=false where trip_id=target and cover;
     update public.trips set cover_path=path_value where id=target;
   end if;
   insert into public.travel_photos(trip_id,user_id,path,saved_id,cover,experience_id)
    values(target,actor,path_value,place,is_cover,(payload->>'experience_id')::uuid);
 when 'expense' then
   select array_agg(user_id order by user_id) into recipients from public.trip_members where trip_id=target;
   insert into public.expenses(trip_id,user_id,category,amount,currency,rate,participants)
     values(target,actor,payload->>'category',(payload->>'amount')::numeric,payload->>'currency',
      (payload->>'rate')::numeric,recipients);
 when 'expense_delete' then
   delete from public.expenses where trip_id=target and id=item and (owner or user_id=actor);
   if not found then raise insufficient_privilege; end if;
 else raise sqlstate 'PT422';
 end case;
 if operation in ('schedule','reorder','item_edit','item_delete') then
   perform public.notify_members(target,actor,'schedule_changed',target,'{}');
 end if;
 if operation in ('visit','quest_status','record','quest_done') then
   insert into public.user_achievements(trip_id,user_id,badge)
    select target,actor,a.id from public.achievements a where a.metric<>'together' and a.threshold<=case a.metric
     when 'visit' then (select count(*) from public.checkins where trip_id=target and user_id=actor and not simulated)
     when 'record' then (select count(*) from public.experiences where trip_id=target and user_id=actor)
     else (select count(*) from public.quest_completions where trip_id=target and user_id=actor and reversed_at is null)
       + (select count(*) from public.quest_participants where trip_id=target and user_id=actor and done_at is not null) end
    on conflict do nothing;
   insert into public.user_achievements(trip_id,user_id,badge)
    select target,m.user_id,a.id from public.achievements a cross join public.trip_members m
    where m.trip_id=target and a.metric='together'
      and a.threshold<=(select count(*) from public.experiences where trip_id=target and together)
    on conflict do nothing;
 end if;
 insert into public.trip_activity(id,trip_id,user_id,action) values(request_id,target,actor,operation);
 return result;
end $$;
revoke all on function public.trip_action(uuid,uuid,text,jsonb) from public,anon;
grant execute on function public.trip_action(uuid,uuid,text,jsonb) to authenticated;

-- ---------------------------------------------------------------- snapshot (schema 4)
create or replace function public.trip_snapshot(target uuid) returns jsonb language plpgsql stable security definer
set search_path='' as $$
declare me uuid:=auth.uid(); t public.trips;
begin
 select * into t from public.trips where id=target;
 if not found or not exists(select from public.trip_members where trip_id=target and user_id=me)
 then raise insufficient_privilege; end if;
 return jsonb_build_object(
 'trip',jsonb_build_object('status',t.status,'phase',public.trip_phase(t),'relation',t.relation,'description',t.description,
   'cover_path',t.cover_path),
 'members',(select jsonb_agg(jsonb_build_object('user_id',m.user_id,'nickname',coalesce(m.nickname,p.display_name),
   'profile_name',p.display_name,'photo',p.photo_path,'avatar',m.avatar,'role',m.role,
   'look',(select look from public.user_characters c where c.user_id=m.user_id),
   'relation',(select f.relation from public.friendships f where f.user_id=me and f.friend_id=m.user_id),
   'sharing',public.sharing_now(target,m.user_id),
   'xp',(select coalesce(sum(x.delta),0) from public.xp_transactions x where x.trip_id=target and x.user_id=m.user_id))
   order by m.created_at,m.user_id) from public.trip_members m left join public.profiles p on p.id=m.user_id where m.trip_id=target),
 'me',(select jsonb_build_object('consent',coalesce(s.consent,false),'hidden_until',s.hidden_until,'background',coalesce(s.background,false),
   'record_route',coalesce(s.record_route,false),'sharing',public.sharing_now(target,me))
   from (select 1) one left join public.location_settings s on s.trip_id=target and s.user_id=me),
 'quests',coalesce((select jsonb_agg(to_jsonb(q)||jsonb_build_object('done_by',(select coalesce(jsonb_agg(p.user_id),'[]')
     from public.quest_participants p where p.quest_id=q.id and p.done_at is not null),
   'crew',to_jsonb(public.quest_crew(q))) order by position nulls last,priority desc,created_at) from public.quests q where trip_id=target),'[]'),
 'xp',(select coalesce(sum(delta),0) from public.xp_transactions where trip_id=target),
 'visits',coalesce((select jsonb_agg(v order by created_at desc) from public.checkins v where trip_id=target),'[]'),
 'badges',coalesce((select jsonb_agg(b.name order by b.first) from (select a.name,min(u.created_at) first
   from public.user_achievements u join public.achievements a on u.badge=a.id
   where u.trip_id=target and (u.user_id=me or a.metric='together') group by a.name) b),'[]'),
 'places',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'label',s.label,'favorite',s.favorite,'google_id',p.google_id,
   'name',s.name,'category',s.category,'lat',s.lat,'lng',s.lng,'osm_ref',s.osm_ref,'created_by',s.created_by,
   'reason',s.reason,'memo',s.memo,'planned_day',s.planned_day,'planned_time',s.planned_time,'cost',s.cost,
   'cost_currency',s.cost_currency,'status',s.status,'updated_by',s.updated_by,'updated_at',s.updated_at,'revision',s.revision,
   'votes',(select coalesce(jsonb_agg(v.user_id),'[]') from public.place_votes v where v.saved_id=s.id)) order by s.created_at,s.id)
   from public.saved_places s left join public.places p on p.id=s.place_id where s.trip_id=target),'[]'),
 'place_comments',coalesce((select jsonb_agg(c order by created_at) from public.place_comments c where trip_id=target),'[]'),
 'comments',coalesce((select jsonb_agg(c order by created_at) from public.experience_comments c where trip_id=target),'[]'),
 'experiences',coalesce((select jsonb_agg(e order by visited_at desc,created_at desc) from public.experiences e where trip_id=target),'[]'),
 'items',coalesce((select jsonb_agg(to_jsonb(i)||jsonb_build_object('day',d.day) order by d.day,i.position)
   from public.itinerary_items i join public.itineraries d on d.id=i.itinerary_id where i.trip_id=target),'[]'),
 'expenses',coalesce((select jsonb_agg(e order by created_at desc) from public.expenses e where trip_id=target),'[]'),
 'notes',coalesce((select jsonb_agg(n order by created_at desc) from public.travel_notes n where trip_id=target),'[]'),
 'photos',coalesce((select jsonb_agg(p order by created_at desc) from public.travel_photos p where trip_id=target),'[]'),
 'activity',coalesce((select jsonb_agg(a order by created_at desc) from (select * from public.trip_activity where trip_id=target order by created_at desc limit 100) a),'[]'),
 'radius',coalesce((select radius from public.trip_options where trip_id=target),100),
 'budget',coalesce((select budget from public.trip_options where trip_id=target),0),
 'schema',4);
end $$;
revoke all on function public.trip_snapshot(uuid) from public,anon;
grant execute on function public.trip_snapshot(uuid) to authenticated;

-- ---------------------------------------------------------------- friend lists
create function public.my_friends() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('card',public.card(f.friend_id),'relation',f.relation,'since',f.created_at,
   'trips_together',(select count(*) from public.trip_members a join public.trip_members b on a.trip_id=b.trip_id
     where a.user_id=f.user_id and b.user_id=f.friend_id),
   'active_trip',(select jsonb_build_object('id',t.id,'name',t.name) from public.trips t
     where exists(select from public.trip_members a where a.trip_id=t.id and a.user_id=f.user_id)
       and exists(select from public.trip_members b where b.trip_id=t.id and b.user_id=f.friend_id)
       and public.trip_phase(t) in ('PLANNING','ACTIVE') order by t.start_date limit 1))
   order by f.created_at desc),'[]')
 from public.friendships f where f.user_id=auth.uid()
$$;
create function public.my_friend_requests() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'received',(select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'relation',r.relation,'created_at',r.created_at,
     'card',public.card(r.from_user)) order by r.created_at desc),'[]') from public.friend_requests r
     where r.to_user=auth.uid() and r.status='pending'),
  'sent',(select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'relation',r.relation,'created_at',r.created_at,
     'card',public.card(r.to_user)) order by r.created_at desc),'[]') from public.friend_requests r
     where r.from_user=auth.uid() and r.status='pending'),
  'blocked',(select coalesce(jsonb_agg(public.card(b.blocked)),'[]') from public.user_blocks b where b.blocker=auth.uid()))
$$;

-- Sharing a trip does not make people friends: friendships come only from a request and its acceptance.

-- ---------------------------------------------------------------- profile photos
-- Private bucket: I write and delete only in my own folder; a photo is readable by me and by people who can
-- already see my card (friends, a pending request either way, or the same trip).
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('avatars','avatars',false,1048576,array['image/jpeg']) on conflict(id) do nothing;
create function public.sees_person(folder text) returns boolean language plpgsql stable security definer set search_path='' as $$
declare person uuid; me uuid:=auth.uid();
begin
 if me is null or folder is null or folder !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
 person:=folder::uuid;
 return person=me
  or exists(select from public.friendships where user_id=me and friend_id=person)
  or exists(select from public.friend_requests where status='pending'
      and ((from_user=me and to_user=person) or (from_user=person and to_user=me)))
  or exists(select from public.trip_members a join public.trip_members b on a.trip_id=b.trip_id
      where a.user_id=me and b.user_id=person);
end $$;
revoke all on function public.sees_person(text) from public,anon;
grant execute on function public.sees_person(text) to authenticated;
create policy avatar_upload on storage.objects for insert to authenticated with check(
 bucket_id='avatars' and (storage.foldername(name))[1]=(select auth.uid())::text and storage.extension(name)='jpg');
create policy avatar_read on storage.objects for select to authenticated using(
 bucket_id='avatars' and public.sees_person((storage.foldername(name))[1]));
create policy avatar_delete on storage.objects for delete to authenticated using(
 bucket_id='avatars' and (storage.foldername(name))[1]=(select auth.uid())::text);

-- ---------------------------------------------------------------- grants
do $$
declare fn text;
begin
 foreach fn in array array['my_profile()','save_profile(jsonb)','rotate_friend_code()','find_friend(text)',
   'request_friend(uuid,text)','answer_friend(uuid,boolean,text)','cancel_friend(uuid)','unfriend(uuid)',
   'label_friend(uuid,text)','block_user(uuid)','unblock_user(uuid)','my_friends()','my_friend_requests()',
   'invite_friends(uuid,uuid[])','my_invitations()','invitation(uuid)','answer_invitation(uuid,boolean)',
   'cancel_invitation(uuid)','make_trip_code(uuid,int,int,boolean)','trip_code_status(uuid)','disable_trip_code(uuid)',
   'preview_trip_code(text)','join_trip_code(text)','set_trip_status(uuid,text)','leave_trip(uuid)',
   'location_prefs(uuid,jsonb)','my_route(uuid)'] loop
   execute format('revoke all on function public.%s from public, anon',fn);
   execute format('grant execute on function public.%s to authenticated',fn);
 end loop;
 foreach fn in array array['blocked_between(uuid,uuid)','code_prefix(text,text)','valid_look(jsonb)','trip_phase(public.trips)'] loop
   execute format('revoke all on function public.%s from public, anon, authenticated',fn);
 end loop;
end $$;
commit;
