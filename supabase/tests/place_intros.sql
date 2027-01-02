-- Cache and limits of AI place introductions (202701060001). Run after all migrations in a disposable database.
begin;
insert into auth.users(id,email) values ('00000000-0000-4000-8000-0000000000b1','one@example.com'),('00000000-0000-4000-8000-0000000000b2','two@example.com');
do $$
declare a uuid:='00000000-0000-4000-8000-0000000000b1'; b uuid:='00000000-0000-4000-8000-0000000000b2'; f text;
begin
 if public.get_place_intro('place:osm:W1:ko:1') is not null then raise exception 'not empty'; end if;
 if not public.take_place_intro(a,2,3) or not public.take_place_intro(a,2,3) or public.take_place_intro(a,2,3) then raise exception 'user limit'; end if;
 if not public.take_place_intro(b,2,3) or public.take_place_intro(b,2,3) then raise exception 'global limit'; end if;
 perform public.save_place_intro('place:osm:W1:ko:1','소개',a,900,120);
 if public.get_place_intro('place:osm:W1:ko:1')->>'text'<>'소개' then raise exception 'not kept'; end if;
 if (select input_tokens+output_tokens from public.place_ai_usage where user_id=a)<>1020 then raise exception 'tokens not counted'; end if;
 -- "Not enough to say" is kept too, so it is not paid for again.
 perform public.save_place_intro('place:osm:W2:ko:1',null,a,1,1);
 if public.get_place_intro('place:osm:W2:ko:1') is null or public.get_place_intro('place:osm:W2:ko:1')->>'text' is not null then raise exception 'thin answer lost'; end if;
 update public.place_intros set expires_at=now()-interval '1 day' where key='place:osm:W1:ko:1';
 if public.get_place_intro('place:osm:W1:ko:1') is not null then raise exception 'expired text shown'; end if;
 foreach f in array array['get_place_intro(text)','take_place_intro(uuid,integer,integer)','save_place_intro(text,text,uuid,integer,integer)'] loop
  if has_function_privilege('authenticated','public.'||f,'execute') or has_function_privilege('anon','public.'||f,'execute') then raise exception 'open to clients: %',f; end if;
  if not has_function_privilege('service_role','public.'||f,'execute') then raise exception 'closed to the server: %',f; end if;
 end loop;
 if has_table_privilege('authenticated','public.place_intros','select') or has_table_privilege('authenticated','public.place_ai_usage','select') then raise exception 'tables open'; end if;
end $$;
rollback;
