-- Undo 202701070001_hidden_couple (after 202701080001_couple_days_down.sql). Lost: who met the two characters. Everyone can pick them again; nobody's character changes.
begin;
create or replace function public.save_profile(changes jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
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
drop function if exists public.couple_saw(), public.my_couple(), public.find_couple(uuid);
drop table if exists public.couple_meetings;
update public.character_items set label=case id when 'boy' then '기본 캐릭터 A' else '기본 캐릭터 B' end where slot='base' and id in ('boy','girl');
commit;
