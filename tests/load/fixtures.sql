-- Disposable local-only accounts for tests/load/places-quota.js.
insert into auth.users(id) values
 ('00000000-0000-4000-8000-000000000011'),
 ('00000000-0000-4000-8000-000000000012'),
 ('00000000-0000-4000-8000-000000000013'),
 ('00000000-0000-4000-8000-000000000014')
on conflict(id) do nothing;
