-- More to dress a traveller with (2027-01-03): animals and their coats, and new hair, faces, clothes and things to carry.
-- Only adds. Saved looks stay as they are, and a look without a kind is a person. Running it again changes nothing.
-- Made from src/features/character/catalog.ts; tests/social.test.mjs compares the two.
begin;
alter table public.character_items drop constraint if exists character_items_slot_check;
alter table public.character_items add constraint character_items_slot_check check(slot in ('base','hair','hairColor','skin','face','top','topColor',
  'bottom','bottomColor','shoes','hat','accessory','bag','kind','fur'));
insert into public.character_items(slot,id,label,value,sort) values
 ('hair','wavy','웨이브',null,8),('hair','buns','만두머리',null,9),('hair','sidepart','가르마',null,10),('hair','spiky','삐죽머리',null,11),('hair','braids','땋은 머리',null,12),('hair','hime','일자 앞머리',null,13),
 ('hairColor','ginger','오렌지','#E08A4F',8),('hairColor','blue','블루','#7C9BE0',9),
 ('face','sparkle','반짝반짝',null,6),('face','kitty','냥냥',null,7),('face','tongue','메롱',null,8),('face','shy','수줍',null,9),
 ('top','overalls','멜빵',null,6),('top','stripe','줄무늬',null,7),('top','padding','패딩',null,8),('top','raincoat','우비',null,9),('top','hanbok','한복',null,10),
 ('topColor','white','화이트','#FFFFFF',10),('topColor','red','레드','#E8615F',11),('topColor','grape','포도','#8F7BD6',12),('topColor','mocha','모카','#B08968',13),
 ('bottomColor','white','화이트','#FFFFFF',10),('bottomColor','red','레드','#E8615F',11),('bottomColor','grape','포도','#8F7BD6',12),('bottomColor','mocha','모카','#B08968',13),
 ('hat','bucket','벙거지',null,7),('hat','beret','베레모',null,8),('hat','earmuffs','귀마개',null,9),('hat','party','고깔모자',null,10),('hat','sprout','새싹',null,11),
 ('accessory','freckles','주근깨',null,5),('accessory','scarf','목도리',null,6),('accessory','heart','하트 안경',null,7),
 ('bag','suitcase','캐리어',null,5),('bag','balloon','풍선',null,6),
 ('kind','human','사람',null,0),('kind','bear','곰',null,1),('kind','rabbit','토끼',null,2),('kind','cat','고양이',null,3),('kind','puppy','강아지',null,4),('kind','fox','여우',null,5),('kind','panda','판다',null,6),('kind','penguin','펭귄',null,7),('kind','chick','병아리',null,8),('kind','frog','개구리',null,9),('kind','hamster','햄스터',null,10),('kind','koala','코알라',null,11),
 ('fur','honey','꿀색','#D9A066',0),('fur','snow','하양','#FFF8F0',1),('fur','cream','크림','#F6DDB5',2),('fur','cocoa','코코아','#9C6B4E',3),('fur','ash','회색','#A9AFBC',4),('fur','ink','먹색','#565B70',5),('fur','orange','주황','#F2995C',6),('fur','lemon','노랑','#FFD966',7),('fur','leaf','초록','#93CB7E',8),('fur','rose','분홍','#F8B6C6',9),('fur','sky','하늘','#9CCBEA',10)
on conflict(slot,id) do nothing;
commit;
