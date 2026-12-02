begin;
set local lock_timeout = '5s';

-- Existing entries retain unknown creation dates. Only future inserts get now().
alter table public.whitelisted_email_addresses add column created_at timestamptz;
alter table public.whitelisted_email_addresses alter column created_at set default now();

commit;
