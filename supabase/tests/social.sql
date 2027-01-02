-- Multiplayer layer (202612240001). Run after all migrations in a disposable database.
-- A, B and D travel together; C is an outsider who must never see their trip or locations.
begin;
set constraints all immediate;
insert into auth.users(id,email) values
 ('00000000-0000-4000-8000-0000000000a1','a@example.com'),
 ('00000000-0000-4000-8000-0000000000b2','b@example.com'),
 ('00000000-0000-4000-8000-0000000000c3','c@example.com'),
 ('00000000-0000-4000-8000-0000000000d4','d@example.com');
create temporary table ctx(k text primary key, v text);
grant all on ctx to authenticated;
-- They have all met the two hidden characters (202701070001; hidden_couple.sql tests that), so they may wear them.
set local role postgres;
insert into public.couple_meetings(user_id,via) select id,'gift' from auth.users where email in ('a@example.com','b@example.com','c@example.com','d@example.com');
set local role authenticated;

-- Accounts: profile and friend code exist from sign-up; onboarding saves nickname, gender, style and look.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000a1',true);
do $$
declare p jsonb;
begin
 p:=public.my_profile();
 if p->>'code' !~ '^TRIP-[2-9A-Z]{4}$' or (p->>'onboarded')::boolean then raise exception 'new profile %',p; end if;
 begin perform public.save_profile('{"look":{"base":"chibi","hair":"rainbow"}}'); raise exception 'bad look saved';
 exception when sqlstate 'PT422' then null; end;
 begin perform public.save_profile('{"nickname":"   "}'); raise exception 'blank nickname saved';
 exception when sqlstate 'PT422' then null; end;
 p:=public.save_profile('{"nickname":"Chan","gender":"male","travel_style":"couple","onboarded":true,
   "look":{"base":"boy","accent":"#7FB3D5"}}');
 if not (p->>'onboarded')::boolean or p->>'nickname'<>'Chan' or p#>>'{look,base}'<>'boy' then raise exception 'saved %',p; end if;
 insert into ctx values('a_code',public.rotate_friend_code());
 if (select v from ctx where k='a_code') !~ '^CHAN-[2-9A-Z]{4}$' then raise exception 'code prefix'; end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000b2',true);
select public.save_profile('{"nickname":"혜지","gender":"female","onboarded":true,"look":{"base":"girl"}}');
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000c3',true);
select public.save_profile('{"nickname":"Outsider","onboarded":true,"look":{"base":"chibi","hair":"bob","hairColor":"mint","skin":"tan",
 "face":"wink","top":"hoodie","topColor":"lilac","bottom":"skirt","bottomColor":"navy","shoes":"boots","hat":"straw",
 "accessory":"glasses","bag":"camera","accent":"#9D8DF1"}}');
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000d4',true);
select public.save_profile('{"nickname":"Dami","onboarded":true,"look":{"base":"chibi"}}');

-- B finds A by code and asks; A sees the request, accepts; both list each other. Self and duplicates refused.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000b2',true);
do $$
declare f jsonb; r jsonb;
begin
 f:=public.find_friend(lower((select v from ctx where k='a_code')));
 if not (f->>'found')::boolean or f#>>'{card,nickname}'<>'Chan' or f#>>'{card,look,base}'<>'boy' or f ? 'email' then raise exception 'find %',f; end if;
 if (public.find_friend('NOPE-2222')->>'found')::boolean then raise exception 'unknown code found'; end if;
 begin perform public.request_friend('00000000-0000-4000-8000-0000000000b2','friend'); raise exception 'self request';
 exception when sqlstate 'PT422' then null; end;
 r:=public.request_friend('00000000-0000-4000-8000-0000000000a1','lover');
 if r->>'status'<>'pending' then raise exception 'request %',r; end if;
 insert into ctx values('req',r->>'id');
 begin perform public.request_friend('00000000-0000-4000-8000-0000000000a1','lover'); raise exception 'duplicate request';
 exception when sqlstate 'PT409' then null; end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000a1',true);
do $$
declare n jsonb:=public.my_notifications(); fr jsonb:=public.my_friend_requests();
begin
 if n#>>'{0,kind}'<>'friend_request' or n#>>'{0,actor,nickname}'<>'혜지' then raise exception 'notification %',n; end if;
 if jsonb_array_length(fr->'received')<>1 then raise exception 'received %',fr; end if;
 perform public.answer_friend((select v::uuid from ctx where k='req'),true,'lover');
 if (select count(*) from public.friendships)<>1 then raise exception 'own rows only (RLS)'; end if;
 if public.my_friends()#>>'{0,relation}'<>'lover' then raise exception 'relation'; end if;
 if public.read_notifications(null)<>0 then raise exception 'answered request still unread'; end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000b2',true);
do $$
begin
 if public.my_friends()#>>'{0,card,nickname}'<>'Chan' then raise exception 'B friend list'; end if;
 if public.my_notifications()#>>'{0,kind}'<>'friend_accepted' then raise exception 'accept notification'; end if;
 begin perform public.request_friend('00000000-0000-4000-8000-0000000000a1','friend'); raise exception 'already friends';
 exception when sqlstate 'PT409' then null; end;
end $$;
-- D asks A; asking back from A accepts at once.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000d4',true);
select public.request_friend('00000000-0000-4000-8000-0000000000a1','friend');
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000a1',true);
do $$
begin
 if public.request_friend('00000000-0000-4000-8000-0000000000d4','friend')->>'status'<>'accepted' then raise exception 'mutual'; end if;
end $$;

-- A makes a trip and invites B (a friend) and C (not a friend: skipped). B sees a minimal preview and accepts.
do $$
declare t uuid;
begin
 insert into public.trips(name,country,city,start_date,end_date,timezone,relation)
  values('찬이와 함께하는 오사카 여행','일본','Osaka',current_date+10,current_date+13,'Asia/Tokyo','couple') returning id into t;
 insert into ctx values('trip',t);
 if public.invite_friends(t,array['00000000-0000-4000-8000-0000000000b2','00000000-0000-4000-8000-0000000000c3']::uuid[])<>1 then
   raise exception 'only friends invited'; end if;
 if (select role from public.trip_members where trip_id=t and user_id='00000000-0000-4000-8000-0000000000a1')<>'OWNER' then
   raise exception 'owner role'; end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000b2',true);
do $$
declare i jsonb:=public.my_invitations();
begin
 if jsonb_array_length(i)<>1 or i#>>'{0,trip,name}'<>'찬이와 함께하는 오사카 여행' or i#>>'{0,inviter,nickname}'<>'Chan'
   or i#>'{0,trip}' ? 'quests' then raise exception 'invitation %',i; end if;
 begin perform public.trip_snapshot((select v::uuid from ctx where k='trip')); raise exception 'snapshot before joining';
 exception when insufficient_privilege then null; end;
 perform public.answer_invitation((i#>>'{0,id}')::uuid,true);
 if public.trip_snapshot((select v::uuid from ctx where k='trip'))#>>'{members,1,relation}'<>'lover' then raise exception 'relation in snapshot'; end if;
end $$;

-- Planning: no location while PLANNING even with consent; B adds a place, A is notified; edits conflict on stale revision.
do $$
declare t uuid:=(select v::uuid from ctx where k='trip'); s jsonb; place uuid;
begin
 s:=public.location_prefs(t,'{"consent":true}');
 if (s->>'sharing')::boolean or s->>'phase'<>'PLANNING' then raise exception 'sharing while planning %',s; end if;
 begin perform public.share_location(t,34.66,135.50,10); raise exception 'shared while planning';
 exception when insufficient_privilege then null; end;
 place:=(public.trip_action(t,gen_random_uuid(),'spot','{"name":"스시집","category":"food","lat":34.67,"lng":135.50}')->>'id')::uuid;
 insert into ctx values('place',place);
 perform public.trip_action(t,gen_random_uuid(),'place_plan',jsonb_build_object('id',place,'revision',1,'reason','먹고 싶어',
   'planned_day',(current_date+11)::text,'planned_time','12:30','cost','3000','cost_currency','JPY','status','planned'));
 begin perform public.trip_action(t,gen_random_uuid(),'place_plan',jsonb_build_object('id',place,'revision',1,'memo','늦은 편집'));
   raise exception 'stale plan saved';
 exception when sqlstate 'PT409' then null; end;
 perform public.trip_action(t,gen_random_uuid(),'vote',jsonb_build_object('saved_id',place,'on',true));
 perform public.trip_action(t,gen_random_uuid(),'vote',jsonb_build_object('saved_id',place,'on',true));
 perform public.trip_action(t,gen_random_uuid(),'place_comment',jsonb_build_object('saved_id',place,'body','여기 꼭!'));
 s:=public.trip_snapshot(t)->'places'->0;
 if s->>'reason'<>'먹고 싶어' or s->>'status'<>'planned' or jsonb_array_length(s->'votes')<>1 or s->>'created_by'<>'00000000-0000-4000-8000-0000000000b2'
   then raise exception 'place %',s; end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000a1',true);
do $$
declare n jsonb:=public.my_notifications();
begin
 if not exists(select from jsonb_array_elements(n) x where x->>'kind'='place_added' and x#>>'{payload,name}'='스시집') then
   raise exception 'place notification %',n; end if;
 if not exists(select from jsonb_array_elements(n) x where x->>'kind'='trip_joined') then raise exception 'joined notification'; end if;
end $$;

-- A trip code: D joins directly (no approval), a second use beyond max_uses is refused, C may preview but not read the trip.
do $$
declare t uuid:=(select v::uuid from ctx where k='trip'); c jsonb;
begin
 c:=public.make_trip_code(t,24,1,false);
 if c->>'code' !~ '^OSAKA-[2-9A-Z]{6}$' then raise exception 'code %',c; end if;
 insert into ctx values('code',c->>'code');
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000d4',true);
do $$
declare p jsonb:=public.preview_trip_code(lower((select v from ctx where k='code')));
begin
 if not (p->>'found')::boolean or p#>>'{trip,city}'<>'Osaka' or jsonb_array_length(p#>'{trip,members}')<>2 then raise exception 'preview %',p; end if;
 if not (public.join_trip_code((select v from ctx where k='code'))->>'joined')::boolean then raise exception 'direct join'; end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000c3',true);
do $$
declare t uuid:=(select v::uuid from ctx where k='trip');
begin
 if (public.preview_trip_code((select v from ctx where k='code'))->>'found')::boolean then raise exception 'used-up code still live'; end if;
 if (public.join_trip_code((select v from ctx where k='code'))->>'joined')::boolean then raise exception 'joined over limit'; end if;
 begin perform public.trip_snapshot(t); raise exception 'outsider snapshot'; exception when insufficient_privilege then null; end;
 begin perform public.member_locations(t); raise exception 'outsider locations'; exception when insufficient_privilege then null; end;
 begin perform public.location_prefs(t,'{"consent":true}'); raise exception 'outsider consent'; exception when insufficient_privilege then null; end;
 if exists(select from public.trips where id=t) then raise exception 'outsider reads trip row'; end if;
 if exists(select from public.notifications where user_id<>'00000000-0000-4000-8000-0000000000c3') then raise exception 'reads others notifications'; end if;
end $$;

-- The trip starts: consenting members share; non-consenting ones are never listed; hiding removes the location.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000a1',true);
do $$
declare t uuid:=(select v::uuid from ctx where k='trip');
begin
 if public.set_trip_status(t,'ACTIVE')->>'phase'<>'ACTIVE' then raise exception 'start'; end if;
 perform public.location_prefs(t,'{"consent":true}');
 perform public.share_location(t,34.668,135.501,8);
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000b2',true);
do $$
declare t uuid:=(select v::uuid from ctx where k='trip'); l jsonb;
begin
 perform public.share_location(t,34.670,135.502,12);
 l:=public.member_locations(t);
 if jsonb_array_length(l)<>1 or l#>>'{0,user_id}'<>'00000000-0000-4000-8000-0000000000a1' then raise exception 'B sees %',l; end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000d4',true);
do $$
declare t uuid:=(select v::uuid from ctx where k='trip');
begin
 if jsonb_array_length(public.member_locations(t))<>2 then raise exception 'D sees both sharers'; end if;
 begin perform public.share_location(t,34.6,135.5,5); raise exception 'shared without consent';
 exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000b2',true);
select public.location_prefs((select v::uuid from ctx where k='trip'),'{"hide_minutes":30}');
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000d4',true);
do $$
begin
 if jsonb_array_length(public.member_locations((select v::uuid from ctx where k='trip')))<>1 then raise exception 'hidden member listed'; end if;
end $$;

-- Route recording: off by default; on, at most one point per 20 s and only my own route is readable; off deletes it.
-- Background updates need their own switch on top of sharing.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000a1',true);
do $$
declare t uuid:=(select v::uuid from ctx where k='trip'); r jsonb;
begin
 perform public.share_location(t,34.669,135.501,8);
 if jsonb_array_length(public.my_route(t))<>0 then raise exception 'route recorded without consent'; end if;
 r:=public.location_prefs(t,'{"record_route":true,"background":true}');
 if not (r->>'record_route')::boolean or not (r->>'background')::boolean then raise exception 'prefs %',r; end if;
 perform public.share_location(t,34.670,135.502,8);
 perform public.share_location(t,34.671,135.503,8);
 if jsonb_array_length(public.my_route(t))<>1 then raise exception 'route throttle %',public.my_route(t); end if;
 perform public.share_location(t,34.672,135.504,500);
 if jsonb_array_length(public.my_route(t))<>1 then raise exception 'inaccurate point kept'; end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000d4',true);
do $$
begin
 if jsonb_array_length(public.my_route((select v::uuid from ctx where k='trip')))<>0 then raise exception 'saw another route'; end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000a1',true);
do $$
declare t uuid:=(select v::uuid from ctx where k='trip'); r jsonb;
begin
 perform public.location_prefs(t,'{"record_route":false}');
 if jsonb_array_length(public.my_route(t))<>0 or exists(select 1 from ctx where false) then raise exception 'route kept after off'; end if;
 -- Withdrawing consent also withdraws background updates.
 r:=public.location_prefs(t,'{"consent":false}');
 if (r->>'background')::boolean or (r->>'sharing')::boolean then raise exception 'background survived %',r; end if;
 perform public.location_prefs(t,'{"consent":true}');
end $$;

-- A together quest for everyone: each part pays its XP once; the quest completes when all three are done.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000a1',true);
do $$
declare t uuid:=(select v::uuid from ctx where k='trip'); q uuid; r jsonb; again uuid:=gen_random_uuid();
begin
 q:=(public.trip_action(t,gen_random_uuid(),'quest_create','{"name":"타코야키 먹기","kind":"SUB","priority":3,"reward":40,
   "proof":"record","together":true}')->>'id')::uuid;
 insert into ctx values('quest',q);
 -- Nobody finishes a quest on a bare button press: each part needs that person's own record of it.
 begin perform public.trip_action(t,gen_random_uuid(),'quest_done',jsonb_build_object('id',q)); raise exception 'part without a record';
 exception when sqlstate 'PT422' then null; end;
 perform public.trip_action(t,gen_random_uuid(),'record',jsonb_build_object('kind','food','together',false,'quest_id',q,'body','바삭','manual',true));
 begin perform public.trip_action(t,gen_random_uuid(),'quest_status',jsonb_build_object('id',q,'revision',1,'status','COMPLETED'));
   raise exception 'together quest completed by one';
 exception when sqlstate 'PT422' then null; end;
 r:=public.trip_action(t,again,'quest_done',jsonb_build_object('id',q));
 if (r->>'delta')::int<>40 or (r->>'completed')::boolean then raise exception 'A part %',r; end if;
 if (public.trip_action(t,again,'quest_done',jsonb_build_object('id',q))->>'replayed')::boolean is not true then raise exception 'replay'; end if;
 begin perform public.trip_action(t,gen_random_uuid(),'quest_done',jsonb_build_object('id',q)); raise exception 'double part';
 exception when sqlstate 'PT409' then null; end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000b2',true);
select public.trip_action((select v::uuid from ctx where k='trip'),gen_random_uuid(),'record',
 jsonb_build_object('kind','food','together',false,'quest_id',(select v from ctx where k='quest'),'manual',true));
select public.trip_action((select v::uuid from ctx where k='trip'),gen_random_uuid(),'quest_done',
 jsonb_build_object('id',(select v from ctx where k='quest')));
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000d4',true);
do $$
declare t uuid:=(select v::uuid from ctx where k='trip'); r jsonb; s jsonb;
begin
 perform public.trip_action(t,gen_random_uuid(),'record',jsonb_build_object('kind','food','together',false,
   'quest_id',(select v from ctx where k='quest'),'manual',true));
 r:=public.trip_action(t,gen_random_uuid(),'quest_done',jsonb_build_object('id',(select v from ctx where k='quest')));
 if not (r->>'completed')::boolean then raise exception 'joint completion %',r; end if;
 s:=public.trip_snapshot(t);
 if (s->>'xp')::int<>120 or s#>>'{quests,0,status}'<>'COMPLETED' or jsonb_array_length(s#>'{quests,0,done_by}')<>3 then
   raise exception 'quest xp %',s->'xp'; end if;
end $$;

-- "Only me" quests cannot be completed by someone else.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000a1',true);
do $$
declare t uuid:=(select v::uuid from ctx where k='trip'); q uuid;
begin
 q:=(public.trip_action(t,gen_random_uuid(),'quest_create','{"name":"시계 구경","kind":"SUB","priority":2,"reward":10,
   "proof":"record","target":"me"}')->>'id')::uuid;
 insert into ctx values('mine',q);
 -- "직접 완료" no longer exists: a quest has to be proven by something.
 begin perform public.trip_action(t,gen_random_uuid(),'quest_create','{"name":"그냥 완료","kind":"SUB","priority":2,"reward":10,
   "proof":"manual"}'); raise exception 'manual proof accepted';
 exception when check_violation then null; end;
 -- A quest with no place and no photo needs a record: pressing done alone is refused, done after a record is fine.
 q:=(public.trip_action(t,gen_random_uuid(),'quest_create','{"name":"강가 벤치에서 쉬기","kind":"SUB","priority":2,"reward":10,
   "category":"free"}')->>'id')::uuid;
 begin perform public.trip_action(t,gen_random_uuid(),'quest_status',jsonb_build_object('id',q,'revision',1,'status','COMPLETED'));
   raise exception 'quest completed without any proof';
 exception when sqlstate 'PT422' then null; end;
 perform public.trip_action(t,gen_random_uuid(),'record',jsonb_build_object('kind','other','together',false,'quest_id',q,'body','바람 좋다','manual',true));
 perform public.trip_action(t,gen_random_uuid(),'quest_status',jsonb_build_object('id',q,'revision',1,'status','COMPLETED'));
 -- A photo quest needs a photo even when its creator picked another proof: a record alone does not do it.
 q:=(public.trip_action(t,gen_random_uuid(),'quest_create','{"name":"강가 사진","kind":"SUB","priority":2,"reward":10,
   "category":"photo","proof":"record"}')->>'id')::uuid;
 perform public.trip_action(t,gen_random_uuid(),'record',jsonb_build_object('kind','other','together',false,'quest_id',q,'manual',true));
 begin perform public.trip_action(t,gen_random_uuid(),'quest_status',jsonb_build_object('id',q,'revision',1,'status','COMPLETED'));
   raise exception 'photo quest completed without a photo';
 exception when sqlstate 'PT422' then null; end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000b2',true);
do $$
begin
 begin perform public.trip_action((select v::uuid from ctx where k='trip'),gen_random_uuid(),'quest_status',
   jsonb_build_object('id',(select v from ctx where k='mine'),'revision',1,'status','COMPLETED')); raise exception 'not assigned';
 exception when sqlstate 'PT422' then null; end;
end $$;

-- B leaves: their location, consent and quest parts go at once; their realtime topic access goes with the membership.
select public.location_prefs((select v::uuid from ctx where k='trip'),'{"hide_minutes":0}');
select public.share_location((select v::uuid from ctx where k='trip'),34.671,135.503,9);
select public.leave_trip((select v::uuid from ctx where k='trip'));
reset role;
do $$
declare t uuid:=(select v::uuid from ctx where k='trip');
begin
 if exists(select from public.member_locations where trip_id=t and user_id='00000000-0000-4000-8000-0000000000b2')
   or exists(select from public.location_settings where trip_id=t and user_id='00000000-0000-4000-8000-0000000000b2') then
   raise exception 'location kept after leaving'; end if;
end $$;
set local role authenticated;

-- A ends the trip: every share stops and nobody can share again.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000a1',true);
do $$
declare t uuid:=(select v::uuid from ctx where k='trip');
begin
 perform public.set_trip_status(t,'COMPLETED');
 begin perform public.share_location(t,34.6,135.5,5); raise exception 'shared after the end';
 exception when insufficient_privilege then null; end;
 if jsonb_array_length(public.member_locations(t))<>0 then raise exception 'locations after the end'; end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000d4',true);
do $$
begin
 if not exists(select from jsonb_array_elements(public.my_notifications()) x where x->>'kind'='trip_ended') then
   raise exception 'end notification'; end if;
 -- Muted kinds are not stored.
 perform public.notification_prefs(array['trip_started'],true);
end $$;

-- An animal in its coat can be saved; a coat nobody made cannot (202701030001).
do $$ declare p jsonb; bad text; begin
 p:=public.save_profile('{"look":{"base":"chibi","kind":"bear","fur":"honey","top":"hanbok","hat":"sprout"}}');
 if p#>>'{look,kind}'<>'bear' or p#>>'{look,fur}'<>'honey' then raise exception 'animal %',p; end if;
 foreach bad in array array['{"look":{"base":"chibi","kind":"dragon"}}','{"look":{"base":"chibi","fur":"plaid"}}'] loop
   begin perform public.save_profile(bad::jsonb); raise exception 'saved %',bad;
   exception when sqlstate 'PT422' then null; end;
 end loop;
end $$;
-- A ready-drawn traveller and its appearance are saved side by side; one nobody drew is not (202701040001). Nothing but the look changes.
do $$ declare p jsonb; before jsonb; bad text; begin
 before:=public.save_profile('{"look":{"base":"boy"}}');
 p:=public.save_profile('{"look":{"base":"travel","characterId":"popo","appearanceGender":"female","hair":"bob"}}');
 if p#>>'{look,characterId}'<>'popo' or p#>>'{look,appearanceGender}'<>'female' or p#>>'{look,hair}'<>'bob' then raise exception 'traveller %',p; end if;
 if (p-'look'-'updated_at') is distinct from (before-'look'-'updated_at') then raise exception 'more than the look changed: % / %',before,p; end if;
 if (select count(*) from public.character_items where slot='characterId')<>20 then raise exception 'travellers'; end if;
 foreach bad in array array['{"look":{"base":"travel","characterId":"unicorn"}}','{"look":{"base":"travel","characterId":"popo","appearanceGender":"none"}}'] loop
   begin perform public.save_profile(bad::jsonb); raise exception 'saved %',bad;
   exception when sqlstate 'PT422' then null; end;
 end loop;
end $$;
-- Blocking removes the friendship and hides the person from code lookups.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000a1',true);
do $$
begin
 perform public.block_user('00000000-0000-4000-8000-0000000000d4');
 if exists(select from public.friendships where friend_id='00000000-0000-4000-8000-0000000000d4') then raise exception 'friend after block'; end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000d4',true);
do $$
begin
 if (public.find_friend((select v from ctx where k='a_code'))->>'found')::boolean then raise exception 'blocked lookup'; end if;
end $$;

-- Profile photos: only into my own folder and only a file that exists; seen by friends, not by strangers.
reset role;
insert into storage.objects(bucket_id,name,owner) values
 ('avatars','00000000-0000-4000-8000-0000000000a1/me.jpg','00000000-0000-4000-8000-0000000000a1'),
 ('avatars','00000000-0000-4000-8000-0000000000b2/me.jpg','00000000-0000-4000-8000-0000000000b2');
grant select on storage.objects to authenticated;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000a1',true);
do $$
begin
 perform public.save_profile('{"photo_path":"00000000-0000-4000-8000-0000000000a1/me.jpg"}');
 if public.my_profile()->>'photo_path'<>'00000000-0000-4000-8000-0000000000a1/me.jpg' then raise exception 'photo not saved'; end if;
 begin perform public.save_profile('{"photo_path":"00000000-0000-4000-8000-0000000000b2/me.jpg"}'); raise exception 'took another photo';
 exception when insufficient_privilege then null; end;
 begin perform public.save_profile('{"photo_path":"00000000-0000-4000-8000-0000000000a1/none.jpg"}'); raise exception 'missing file';
 exception when insufficient_privilege then null; end;
 perform public.save_profile('{"photo_path":null}');
 perform public.save_profile('{"photo_path":"00000000-0000-4000-8000-0000000000a1/me.jpg"}');
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000b2',true);
do $$
begin
 if not exists(select from storage.objects where bucket_id='avatars' and name like '00000000-0000-4000-8000-0000000000a1/%')
   then raise exception 'friend cannot see photo'; end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000c3',true);
do $$
begin
 if exists(select from storage.objects where bucket_id='avatars' and name not like '00000000-0000-4000-8000-0000000000c3/%')
   then raise exception 'stranger sees photos'; end if;
end $$;
-- Trip cover: only the owner clears it.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000d4',true);
do $$
begin
 begin perform public.trip_action((select v::uuid from ctx where k='trip'),gen_random_uuid(),'cover_clear','{}');
   raise exception 'member cleared cover';
 exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000a1',true);
select public.trip_action((select v::uuid from ctx where k='trip'),gen_random_uuid(),'cover_clear','{}');

-- Push claims are for the server only.
do $$
begin
 begin perform public.claim_push(10); raise exception 'client claimed pushes';
 exception when insufficient_privilege then null; end;
end $$;
rollback;
