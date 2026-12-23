-- Quest completion criteria (202612210001): GPS-verified arrival for quests at a place, a photo for
-- photo and food quests, and check-ins that upgrade (preview -> real, manual -> GPS) with XP granted once.
-- Run after all migrations in a disposable database.
begin;
set constraints all immediate;
insert into auth.users(id) values ('00000000-0000-4000-8000-000000000041');
-- Stand-in for an uploaded file: the photo action checks storage for the object.
grant insert on storage.objects to authenticated;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000041',true);
do $$
declare t uuid; a uuid; b uuid; q_visit uuid; q_photo uuid; q_free uuid; rev int; r jsonb; s jsonb; e uuid;
 me uuid:='00000000-0000-4000-8000-000000000041'; path text;
begin
 insert into public.trips(name,country,city,start_date,end_date,timezone)
  values('오사카','일본','오사카',current_date,current_date+3,'Asia/Tokyo') returning id into t;
 a:=(public.trip_action(t,gen_random_uuid(),'spot','{"name":"오사카성","category":"sight","lat":34.6873,"lng":135.5262}')->>'id')::uuid;
 b:=(public.trip_action(t,gen_random_uuid(),'spot','{"name":"글리코","category":"sight","lat":34.6688,"lng":135.5013}')->>'id')::uuid;
 q_visit:=(public.trip_action(t,gen_random_uuid(),'quest_create',jsonb_build_object('name','천수각','kind','SUB','priority',3,
   'reward',100,'saved_id',a,'category','visit'))->>'id')::uuid;
 q_photo:=(public.trip_action(t,gen_random_uuid(),'quest_create',jsonb_build_object('name','글리코 사진','kind','SUB','priority',3,
   'reward',100,'saved_id',b,'category','photo'))->>'id')::uuid;
 q_free:=(public.trip_action(t,gen_random_uuid(),'quest_create',jsonb_build_object('name','산책','kind','SUB','priority',3,
   'reward',50))->>'id')::uuid;

 -- A manual stamp (or a fix 1 km away) is not an arrival: the quest cannot complete.
 r:=public.trip_action(t,gen_random_uuid(),'visit',jsonb_build_object('saved_id',a,'manual',true,'memo','',
   'gps',jsonb_build_object('lat',34.6960,'lng',135.5262,'accuracy',10)));
 if (r->>'verified')::boolean or (r->>'delta')::int<>30 then raise exception 'far fix: %', r; end if;
 select (x->>'revision')::int into rev from jsonb_array_elements(public.trip_snapshot(t)->'quests') x where x->>'id'=q_visit::text;
 begin
   perform public.trip_action(t,gen_random_uuid(),'quest_status',jsonb_build_object('id',q_visit,'revision',rev,'status','COMPLETED'));
   raise exception 'completed without arrival';
 exception when sqlstate 'PT422' then null;
 end;
 -- Standing there later upgrades the same check-in to verified, without a second 30 XP.
 r:=public.trip_action(t,gen_random_uuid(),'visit',jsonb_build_object('saved_id',a,'manual',false,'memo','',
   'gps',jsonb_build_object('lat',34.6874,'lng',135.5261,'accuracy',15)));
 if not (r->>'verified')::boolean or r ? 'delta' then raise exception 'upgrade: %', r; end if;
 s:=public.trip_snapshot(t);
 if jsonb_array_length(s->'visits')<>1 or (s#>>'{visits,0,manual}')::boolean then raise exception 'visits: %', s->'visits'; end if;
 r:=public.trip_action(t,gen_random_uuid(),'quest_status',jsonb_build_object('id',q_visit,'revision',rev,'status','COMPLETED'));
 if (r->>'delta')::int<>100 then raise exception 'visit quest xp: %', r; end if;
 -- A second verified arrival at the same place is a repeat.
 begin
   perform public.trip_action(t,gen_random_uuid(),'visit',jsonb_build_object('saved_id',a,'manual',false,'memo','',
     'gps',jsonb_build_object('lat',34.6874,'lng',135.5261)));
   raise exception 'repeat visit accepted';
 exception when sqlstate 'PT409' then null;
 end;

 -- A preview arrival earns nothing; the real arrival afterwards upgrades it and earns the 30 XP.
 r:=public.trip_action(t,gen_random_uuid(),'visit',jsonb_build_object('saved_id',b,'manual',true,'memo','','simulated',true));
 if r ? 'delta' then raise exception 'preview xp: %', r; end if;
 r:=public.trip_action(t,gen_random_uuid(),'visit',jsonb_build_object('saved_id',b,'manual',false,'memo','',
   'gps',jsonb_build_object('lat',34.6689,'lng',135.5014,'accuracy',30)));
 if not (r->>'verified')::boolean or (r->>'delta')::int<>30 then raise exception 'preview upgrade: %', r; end if;

 -- Arrived, but a photo quest still needs a photo on a record of it.
 select (x->>'revision')::int into rev from jsonb_array_elements(public.trip_snapshot(t)->'quests') x where x->>'id'=q_photo::text;
 begin
   perform public.trip_action(t,gen_random_uuid(),'quest_status',jsonb_build_object('id',q_photo,'revision',rev,'status','COMPLETED'));
   raise exception 'photo quest completed without a photo';
 exception when sqlstate 'PT422' then null;
 end;
 e:=(public.trip_action(t,gen_random_uuid(),'record',jsonb_build_object('kind','sight','together',true,'saved_id',b,
   'quest_id',q_photo,'manual',true))->>'id')::uuid;
 path:=t||'/'||me||'/glico.jpg';
 insert into storage.objects(bucket_id,name) values('trip-photos',path);
 perform public.trip_action(t,gen_random_uuid(),'photo',jsonb_build_object('path',path,'cover',false,'saved_id',b,'experience_id',e));
 r:=public.trip_action(t,gen_random_uuid(),'quest_status',jsonb_build_object('id',q_photo,'revision',rev,'status','COMPLETED'));
 if (r->>'delta')::int<>100 then raise exception 'photo quest xp: %', r; end if;

 -- A quest without a place is proven by a record of it (202612250001): not by the button alone.
 select (x->>'revision')::int into rev from jsonb_array_elements(public.trip_snapshot(t)->'quests') x where x->>'id'=q_free::text;
 begin
   perform public.trip_action(t,gen_random_uuid(),'quest_status',jsonb_build_object('id',q_free,'revision',rev,'status','COMPLETED'));
   raise exception 'free quest completed without a record';
 exception when sqlstate 'PT422' then null;
 end;
 perform public.trip_action(t,gen_random_uuid(),'record',jsonb_build_object('kind','other','together',true,'quest_id',q_free,'manual',true));
 r:=public.trip_action(t,gen_random_uuid(),'quest_status',jsonb_build_object('id',q_free,'revision',rev,'status','COMPLETED'));
 if (r->>'delta')::int<>50 then raise exception 'free quest xp: %', r; end if;
 if (public.trip_snapshot(t)->>'xp')::int<>30+100+30+100+50 then raise exception 'total xp: %', public.trip_snapshot(t)->>'xp'; end if;
end $$;
rollback;
