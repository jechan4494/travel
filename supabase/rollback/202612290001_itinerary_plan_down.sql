-- Undo 202612290001_itinerary_plan. Lost: which stops were marked as booked. Stops moved to another day stay there.
begin;
drop function if exists public.item_plan(uuid,uuid,jsonb);
alter table public.itinerary_items drop column if exists fixed;
commit;
