-- 찬 and 찌스, the two pixel-art characters, are met on the way instead of picked from the start (docs/hidden-couple.md).
-- Whether someone has met them is worked out here from recorded arrivals; the app cannot claim it.
-- Undo: supabase/rollback/202701070001_hidden_couple_down.sql.
begin;
insert into public.character_items(slot,id,label,value,sort) values
 ('base','boy','찬',null,1),('base','girl','찌스',null,2)
on conflict(slot,id) do update set label=excluded.label;

create table public.couple_meetings(
 user_id uuid primary key references auth.users on delete cascade,
 -- together: three places in one day with a mate. alone: three finished trips. kept: wore one of them before they were hidden. gift: given by hand.
 via text not null check(via in ('together','alone','kept','gift')),
 met_at timestamptz not null default now(),
 seen_at timestamptz
);
alter table public.couple_meetings enable row level security;
revoke all on public.couple_meetings from public,anon,authenticated;

-- Nobody loses the character they wear: on their account, or picked on a trip before characters moved to the account.
insert into public.couple_meetings(user_id,via,seen_at)
select user_id,'kept',now() from public.user_characters where look->>'base' in ('boy','girl')
union select m.user_id,'kept',now() from public.trip_members m
 where m.avatar->>'model' in ('boy','girl') and not exists(select from public.user_characters c where c.user_id=m.user_id)
  and exists(select from auth.users u where u.id=m.user_id)
on conflict do nothing;

-- Has this person met them? Looks at their arrivals the first time it is true, and remembers it. Only arrivals confirmed by GPS count.
create function public.find_couple(person uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare how text;
begin
 if person is null then return false; end if;
 if exists(select from public.couple_meetings where user_id=person) then return true; end if;
 if exists(select from public.checkins a
   join public.checkins b on b.trip_id=a.trip_id and b.saved_id=a.saved_id and b.user_id<>a.user_id and not b.manual and not b.simulated
   join public.trips t on t.id=a.trip_id
   where a.user_id=person and not a.manual and not a.simulated
    and (a.created_at at time zone t.timezone)::date=(b.created_at at time zone t.timezone)::date
   group by a.trip_id,b.user_id,(a.created_at at time zone t.timezone)::date having count(*)>=3) then how:='together';
 elsif (select count(distinct t.start_date) from public.trips t
   where public.trip_phase(t)='COMPLETED' and exists(select from public.checkins c
    where c.trip_id=t.id and c.user_id=person and not c.manual and not c.simulated))>=3 then how:='alone';
 end if;
 if how is null then return false; end if;
 insert into public.couple_meetings(user_id,via) values(person,how) on conflict do nothing;
 return true;
end $$;
revoke all on function public.find_couple(uuid) from public,anon,authenticated;

create function public.my_couple() returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
 if me is null then raise insufficient_privilege; end if;
 if not public.find_couple(me) then return '{"met":false}'; end if;
 return (select jsonb_build_object('met',true,'via',via,'fresh',seen_at is null) from public.couple_meetings where user_id=me);
end $$;

create function public.couple_saw() returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise insufficient_privilege; end if;
 update public.couple_meetings set seen_at=coalesce(seen_at,now()) where user_id=auth.uid();
end $$;
revoke all on function public.my_couple(),public.couple_saw() from public,anon;
grant execute on function public.my_couple(),public.couple_saw() to authenticated;

-- As in 202612240001, and these two can be worn only after meeting them.
create or replace function public.save_profile(changes jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); nick text:=nullif(trim(changes->>'nickname'),'');
begin
 if me is null then raise insufficient_privilege; end if;
 if changes ? 'nickname' and (nick is null or length(nick)>20) then raise sqlstate 'PT422' using message='nickname'; end if;
 if changes ? 'look' and not public.valid_look(changes->'look') then raise sqlstate 'PT422' using message='look'; end if;
 if changes#>>'{look,base}' in ('boy','girl') and not public.find_couple(me) then raise sqlstate 'PT422' using message='hidden'; end if;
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
commit;
