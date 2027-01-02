-- The 20 ready-drawn travellers, each with a male and a female appearance (2027-01-04).
-- Only adds choices to the catalogue that checks a saved look. Looks, levels, XP and achievements are not touched, and
-- appearanceGender is how the character looks, never the person's own gender. Running it again changes nothing.
-- Made from src/features/character/catalog.ts; tests/social.test.mjs compares the two.
begin;
alter table public.character_items drop constraint if exists character_items_slot_check;
alter table public.character_items add constraint character_items_slot_check check(slot in ('base','hair','hairColor','skin','face','top','topColor',
  'bottom','bottomColor','shoes','hat','accessory','bag','kind','fur','characterId','appearanceGender'));
insert into public.character_items(slot,id,label,value,sort) values
 ('base','travel','여행 캐릭터',null,3),('characterId','luka','루카',null,0),('characterId','momo','모모',null,1),('characterId','noa','노아',null,2),
 ('characterId','rat','토리',null,3),('characterId','ox','우디',null,4),('characterId','tiger','호야',null,5),('characterId','coco','코코',null,6),
 ('characterId','draco','드라코',null,7),('characterId','snake','미로',null,8),('characterId','horse','마루',null,9),('characterId','sheep','몽실',null,10),
 ('characterId','monkey','몽키',null,11),('characterId','rooster','꼬꼬',null,12),('characterId','dog','뭉치',null,13),('characterId','pig','피코',null,14),
 ('characterId','popo','포포',null,15),('characterId','pin','핀',null,16),('characterId','bami','밤이',null,17),('characterId','lulu','루루',null,18),
 ('characterId','moru','모루',null,19),('appearanceGender','male','남자',null,0),('appearanceGender','female','여자',null,1)
on conflict(slot,id) do nothing;
commit;
