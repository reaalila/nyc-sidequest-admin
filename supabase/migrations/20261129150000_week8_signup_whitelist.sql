begin;

-- Administrative storage only. No signup hooks, policies on auth.users, or seed entries.
create table public.allowed_signup_domains (
  id uuid primary key default gen_random_uuid(),
  domain text not null unique check (
    char_length(domain) <= 253
    and (domain collate "C") ~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?([.][a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$'
    and (domain collate "C") ~ '[.][a-z0-9-]*[a-z][a-z0-9-]*$'
  )
);

create table public.whitelisted_email_addresses (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (
    char_length(email) <= 254
    and char_length(split_part(email, '@', 1)) between 1 and 64
    and (split_part(email, '@', 1) collate "C") ~ $atom$^[a-z0-9!#$%&'*+/=?^_`{|}~-]+([.][a-z0-9!#$%&'*+/=?^_`{|}~-]+)*$$atom$
    and split_part(email, '@', 2) <> ''
    and (split_part(email, '@', 2) collate "C") ~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?([.][a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$'
    and (split_part(email, '@', 2) collate "C") ~ '[.][a-z0-9-]*[a-z][a-z0-9-]*$'
    and char_length(email) - char_length(replace(email, '@', '')) = 1
  )
);

alter table public.allowed_signup_domains enable row level security;
alter table public.whitelisted_email_addresses enable row level security;
revoke all on public.allowed_signup_domains, public.whitelisted_email_addresses from public, anon, authenticated, service_role;
grant select, delete on public.allowed_signup_domains, public.whitelisted_email_addresses to service_role;
grant insert (domain), update (domain) on public.allowed_signup_domains to service_role;
grant insert (email), update (email) on public.whitelisted_email_addresses to service_role;

commit;
