begin;
set local lock_timeout = '5s';

create table public.llm_providers (
  id uuid primary key default gen_random_uuid(),
  provider_key text not null unique check (provider_key ~ '^[a-z][a-z0-9_-]{0,63}$'),
  name text not null check (name = btrim(name) and char_length(name) between 1 and 120),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  modified_at timestamptz,
  modified_by uuid references auth.users(id) on delete set null
);

create table public.llm_models (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.llm_providers(id) on delete restrict,
  provider_model_id text not null check (provider_model_id ~ '^[A-Za-z0-9][A-Za-z0-9._:/-]{0,199}$'),
  name text not null check (name = btrim(name) and char_length(name) between 1 and 120),
  supports_temperature boolean,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  modified_at timestamptz,
  modified_by uuid references auth.users(id) on delete set null,
  unique (provider_id, provider_model_id)
);

alter table public.llm_providers enable row level security;
alter table public.llm_models enable row level security;
revoke all on public.llm_providers, public.llm_models from public, anon, authenticated, service_role;
grant select, insert, delete on public.llm_providers, public.llm_models to service_role;
-- Provider keys stay stable. Model identity changes are guarded below.
grant update (name, modified_at, modified_by) on public.llm_providers to service_role;
grant update (name, provider_id, provider_model_id, supports_temperature, modified_at, modified_by) on public.llm_models to service_role;

-- Seeds are migration-created. There is no authenticated administrator to attribute.
insert into public.llm_providers (provider_key, name) values ('google', 'Google');
-- Google documents temperature configuration for Gemini 3 and recommends keeping its default.
-- https://ai.google.dev/gemini-api/docs/gemini-3#temperature
insert into public.llm_models (provider_id, provider_model_id, name, supports_temperature)
select id, 'gemini-3.5-flash-lite', 'Gemini 3.5 Flash-Lite', true
from public.llm_providers where provider_key = 'google';

alter table public.llm_responses add column llm_model_id uuid
  references public.llm_models(id) on delete restrict;
create index llm_responses_llm_model_idx on public.llm_responses (llm_model_id)
  where llm_model_id is not null;
create index llm_responses_recorded_model_idx on public.llm_responses (provider_key, model_identifier);

-- The recorder already writes the exact provider and model on every attempted call.
-- Resolve from those snapshots, including retries and failures. Unregistered pairs stay null.
create function public.resolve_llm_response_model() returns trigger
language plpgsql set search_path = '' as $$
begin
  select m.id into new.llm_model_id
  from public.llm_models m
  join public.llm_providers p on p.id = m.provider_id
  where p.provider_key = new.provider_key and m.provider_model_id = new.model_identifier
  for share of m;
  return new;
end;
$$;

create trigger resolve_llm_response_model
before insert or update of llm_model_id, provider_key, model_identifier on public.llm_responses
for each row execute function public.resolve_llm_response_model();

-- Set the nullable FK for exact historical matches only. All recorded fields are preserved.
update public.llm_responses r set llm_model_id = m.id
from public.llm_models m join public.llm_providers p on p.id = m.provider_id
where r.llm_model_id is null and r.provider_key = p.provider_key and r.model_identifier = m.provider_model_id;

-- Check immutable chain definitions and unmatched history as well as the foreign keys.
create function public.protect_llm_registry_identity() returns trigger
language plpgsql set search_path = '' as $$
declare
  recorded_provider text;
  recorded_model text;
begin
  if tg_op = 'UPDATE' then
    if new.provider_id = old.provider_id and new.provider_model_id = old.provider_model_id then
      return new;
    end if;
    if exists (select 1 from public.llm_responses where llm_model_id = old.id) then
      raise exception using errcode = '23503', message = 'Registry entry is referenced by a recorded response';
    end if;
  end if;
  if tg_table_name = 'llm_models' then
    select provider_key into recorded_provider from public.llm_providers where id = old.provider_id;
    recorded_model := old.provider_model_id;
  else
    recorded_provider := old.provider_key;
  end if;
  if exists (
    select 1 from public.prompt_chain_steps s
    where s.provider_key = recorded_provider and (recorded_model is null or s.model_identifier = recorded_model)
  ) or exists (
    select 1 from public.llm_responses r
    where r.provider_key = recorded_provider and (recorded_model is null or r.model_identifier = recorded_model)
  ) then
    raise exception using errcode = '23503', message = 'Registry entry is referenced by a prompt chain or recorded response';
  end if;
  if tg_op = 'UPDATE' then return new; end if;
  return old;
end;
$$;

create trigger protect_llm_model_identity before delete or update of provider_id, provider_model_id on public.llm_models
for each row execute function public.protect_llm_registry_identity();
create trigger protect_llm_provider_delete before delete on public.llm_providers
for each row execute function public.protect_llm_registry_identity();
revoke execute on function public.resolve_llm_response_model(), public.protect_llm_registry_identity()
  from public, anon, authenticated;

-- Flatten only for the admin response list so all text and related IDs can be searched in one query.
create view public.llm_response_registry_list with (security_invoker = true) as
select r.id, r.started_at, r.llm_model_id, m.provider_id, r.chain_run_id, c.request_id,
       g.requester_id, s.step_id, r.step_run_id, left(r.response_text, 2048) as response_excerpt,
       r.response_text, r.user_prompt, r.system_prompt, r.status, r.attempt_number,
       concat_ws(' ', r.id, r.llm_model_id, m.provider_id, r.chain_run_id,
                 c.request_id, g.requester_id, s.step_id, r.step_run_id) as associated_ids
from public.llm_responses r
join public.prompt_chain_step_runs s on s.id = r.step_run_id and s.chain_run_id = r.chain_run_id
join public.prompt_chain_runs c on c.id = s.chain_run_id
join public.generation_requests g on g.id = c.request_id
left join public.llm_models m on m.id = r.llm_model_id;

revoke all on public.llm_response_registry_list from public, anon, authenticated, service_role;
grant select on public.llm_response_registry_list to service_role;

commit;
