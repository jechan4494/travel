-- Upgrade checks for 202612240001 (run with SPLIT=202612240001 SEED=before_social.sql).
do $$
declare t uuid:=(select trip from public.upgrade_ctx);
begin
 -- Nothing lost.
 if (select count(*) from public.trips)<>1 or (select count(*) from public.trip_members where trip_id=t)<>2
    or (select count(*) from public.saved_places where trip_id=t)<>1 then raise exception 'data lost'; end if;
 if (select avatar->>'model' from public.trip_members where user_id='00000000-0000-4000-8000-0000000000a2')<>'girl'
   then raise exception 'old avatar changed'; end if;
 -- The old pick became B's account character; A, who never picked, has none and chooses in onboarding.
 if (select look->>'base' from public.user_characters where user_id='00000000-0000-4000-8000-0000000000a2')<>'girl'
   or (select look->>'accent' from public.user_characters where user_id='00000000-0000-4000-8000-0000000000a2')<>'#FF8FAB'
   then raise exception 'character not carried over'; end if;
 if exists(select from public.user_characters where user_id='00000000-0000-4000-8000-0000000000a1') then raise exception 'invented a look'; end if;
 -- Everyone has a profile and a friend code; nobody was made friends with anyone.
 if (select count(*) from public.profiles)<>3 or (select count(*) from public.friend_codes)<>3 then raise exception 'profiles/codes'; end if;
 if exists(select from public.friendships) then raise exception 'co-members were befriended'; end if;
 -- Nobody inherited location consent; B's old location is kept but not shown until B agrees again.
 if exists(select from public.location_settings where consent or background) then raise exception 'consent inherited'; end if;
 if not exists(select from public.member_locations where user_id='00000000-0000-4000-8000-0000000000a2') then raise exception 'row dropped'; end if;
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000a1',true);
 set local role authenticated;
 if jsonb_array_length(public.member_locations(t))<>0 then raise exception 'unconsented location shown'; end if;
 -- Background needs sharing consent first.
 begin
   perform public.location_prefs(t,'{"background":true}');
   raise exception 'background without consent';
 exception when sqlstate 'PT422' then null;
 end;
 reset role;
end $$;
