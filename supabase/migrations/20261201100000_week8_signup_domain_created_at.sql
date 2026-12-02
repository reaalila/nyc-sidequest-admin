begin;
set local lock_timeout = '5s';

-- Set the default separately so existing rows keep their unknown creation time.
alter table public.allowed_signup_domains add column created_at timestamptz;
alter table public.allowed_signup_domains alter column created_at set default now();

commit;
