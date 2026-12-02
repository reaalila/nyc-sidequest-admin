begin;

-- Additive migration. Confirm public.sidequests(id) is a UUID key before applying.
create table public.prompt_chains (
  id uuid primary key default gen_random_uuid(),
  slug text not null check (btrim(slug) <> ''),
  version integer not null check (version > 0),
  name text not null check (btrim(name) <> ''),
  description text,
  created_at timestamptz not null default now(),
  unique (slug, version)
);

create table public.prompt_chain_steps (
  id uuid primary key default gen_random_uuid(),
  chain_id uuid not null references public.prompt_chains(id),
  position integer not null check (position > 0),
  name text not null check (btrim(name) <> ''),
  kind text not null check (kind in ('llm', 'code')),
  provider_key text,
  model_identifier text,
  input_type text not null,
  output_type text not null,
  system_prompt_template text,
  user_prompt_template text,
  unique (chain_id, position),
  unique (chain_id, id),
  check (
    (kind = 'llm' and provider_key is not null and model_identifier is not null)
    or (kind = 'code' and provider_key is null and model_identifier is null)
  )
);

create table public.prompt_chain_mixes (
  id uuid primary key default gen_random_uuid(),
  slug text not null check (btrim(slug) <> ''),
  version integer not null check (version > 0),
  name text not null check (btrim(name) <> ''),
  created_at timestamptz not null default now(),
  unique (slug, version)
);

-- Each ordered slot schedules one run of a chain version. Repeated chain IDs
-- represent an output count greater than one. The default mix uses one slot.
-- Write each new mix version and its complete set of slots in one transaction.
create table public.prompt_chain_mix_slots (
  mix_id uuid not null references public.prompt_chain_mixes(id),
  position integer not null check (position > 0),
  chain_id uuid not null references public.prompt_chains(id),
  primary key (mix_id, position),
  unique (mix_id, position, chain_id)
);

-- One active selection for SideQuest generation. The foreign key requires
-- a first slot before a mix can be selected.
create table public.active_prompt_chain_mix (
  singleton boolean primary key default true check (singleton),
  mix_id uuid not null,
  first_position integer generated always as (1) stored,
  revision bigint not null default 1 check (revision > 0),
  foreign key (mix_id, first_position)
    references public.prompt_chain_mix_slots(mix_id, position)
);

-- Seed configuration only. The existing route still owns the actual prompt.
with default_chain as (
  insert into public.prompt_chains (slug, version, name, description)
  values ('sidequest-itinerary', 1, 'SideQuest itinerary',
          'Existing Gemini itinerary generation with local validation and formatting')
  returning id
),
default_mix as (
  insert into public.prompt_chain_mixes (slug, version, name)
  values ('sidequest-default', 1, 'Single SideQuest itinerary')
  returning id
),
default_steps as (
  insert into public.prompt_chain_steps
    (chain_id, position, name, kind, provider_key, model_identifier, input_type, output_type)
  select default_chain.id, step.*
  from default_chain
  cross join (values
    (1, 'Generate itinerary', 'llm', 'google', 'gemini-3.5-flash-lite', 'text', 'json'),
    (2, 'Parse and validate itinerary', 'code', null, null, 'text', 'json'),
    (3, 'Format draft', 'code', null, null, 'json', 'text')
  ) as step(position, name, kind, provider_key, model_identifier, input_type, output_type)
),
default_slot as (
  insert into public.prompt_chain_mix_slots (mix_id, position, chain_id)
  select default_mix.id, 1, default_chain.id
  from default_mix cross join default_chain
  returning mix_id
)
insert into public.active_prompt_chain_mix (mix_id)
select mix_id from default_slot;

-- Each request selects one mix version and exists independently of a saved draft.
create table public.generation_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid references auth.users(id) on delete set null,
  mix_id uuid not null references public.prompt_chain_mixes(id),
  user_request text not null check (btrim(user_request) <> ''),
  request_constraints jsonb not null default '{}'::jsonb
    check (jsonb_typeof(request_constraints) = 'object'),
  status text not null default 'running'
    check (status in ('running', 'succeeded', 'partially_succeeded', 'failed', 'interrupted')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  error_code text,
  error_message text,
  unique (id, mix_id),
  check ((status = 'running') = (finished_at is null)),
  check (finished_at is null or finished_at >= started_at)
);

create table public.prompt_chain_runs (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null,
  mix_id uuid not null,
  mix_position integer not null,
  chain_id uuid not null,
  status text not null default 'running'
    check (status in ('running', 'succeeded', 'failed', 'interrupted')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  error_code text,
  error_message text,
  unique (request_id, mix_position),
  unique (id, chain_id),
  foreign key (request_id, mix_id) references public.generation_requests(id, mix_id),
  foreign key (mix_id, mix_position, chain_id)
    references public.prompt_chain_mix_slots(mix_id, position, chain_id),
  check ((status = 'running') = (finished_at is null)),
  check (finished_at is null or finished_at >= started_at)
);

create table public.prompt_chain_step_runs (
  id uuid primary key default gen_random_uuid(),
  chain_run_id uuid not null,
  chain_id uuid not null,
  step_id uuid not null,
  execution_number integer not null default 1 check (execution_number > 0),
  -- Capture application inputs and outputs at the step boundary. Leave output
  -- NULL when the step produced none. Provider prompts and retries live below.
  actual_input jsonb not null,
  actual_output jsonb,
  -- For a step that renders prompts as part of its work, capture that text.
  -- Ordinary code steps such as validation leave these fields NULL.
  rendered_system_prompt text,
  rendered_user_prompt text,
  status text not null default 'running'
    check (status in ('running', 'succeeded', 'failed', 'interrupted')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  error_code text,
  error_message text,
  unique (chain_run_id, step_id, execution_number),
  unique (chain_run_id, id),
  foreign key (chain_run_id, chain_id) references public.prompt_chain_runs(id, chain_id),
  foreign key (chain_id, step_id) references public.prompt_chain_steps(chain_id, id),
  check ((status = 'running') = (finished_at is null)),
  check (finished_at is null or finished_at >= started_at)
);

-- One row per provider call, including calls that return no response body.
create table public.llm_responses (
  id uuid primary key default gen_random_uuid(),
  chain_run_id uuid not null,
  step_run_id uuid not null,
  attempt_number integer not null check (attempt_number > 0),
  provider_key text not null check (btrim(provider_key) <> ''),
  model_identifier text not null check (btrim(model_identifier) <> ''),
  system_prompt text, -- NULL when the provider call has no separate system instruction.
  user_prompt text not null, -- Exact input, including any validation retry instructions.
  actual_input jsonb, -- Additional structured or non-text provider input, when present.
  actual_output jsonb, -- Structured provider output, when present. Preserve raw text separately.
  request_config jsonb not null default '{}'::jsonb
    check (jsonb_typeof(request_config) = 'object'),
  response_text text,
  provider_response_id text,
  response_metadata jsonb not null default '{}'::jsonb
    check (jsonb_typeof(response_metadata) = 'object'),
  status text not null default 'running'
    check (status in (
      'running', 'accepted', 'provider_error', 'parse_error',
      'validation_error', 'interrupted'
    )),
  error_code text,
  error_message text,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  processing_ms integer check (processing_ms >= 0),
  unique (step_run_id, attempt_number),
  unique (chain_run_id, id),
  foreign key (chain_run_id, step_run_id)
    references public.prompt_chain_step_runs(chain_run_id, id),
  check ((status = 'running') = (finished_at is null)),
  check (finished_at is null or finished_at >= started_at),
  check (status <> 'accepted' or response_text is not null or actual_output is not null)
);

-- Finalize an accepted attempt, its output, and the chain run together.
-- Derive the request outcome after all scheduled runs reach a terminal state.
-- This snapshot is independent of later edits to the published or unpublished SideQuest.
create table public.generated_outputs (
  id uuid primary key default gen_random_uuid(),
  chain_run_id uuid not null unique references public.prompt_chain_runs(id),
  response_id uuid not null,
  sidequest_id uuid unique references public.sidequests(id) on delete set null,
  title text not null check (btrim(title) <> ''),
  rendered_guide text not null check (btrim(rendered_guide) <> ''),
  itinerary jsonb not null check (jsonb_typeof(itinerary) = 'object'),
  created_at timestamptz not null default now(),
  foreign key (chain_run_id, response_id) references public.llm_responses(chain_run_id, id)
);

create index generation_requests_started_idx on public.generation_requests (started_at desc, id);
create index generation_requests_status_idx on public.generation_requests (status, started_at desc, id);
create index generation_requests_requester_idx on public.generation_requests (requester_id, started_at desc);
create index generation_requests_mix_idx on public.generation_requests (mix_id, started_at desc);
create index prompt_chain_mix_slots_chain_idx on public.prompt_chain_mix_slots (chain_id);
create index prompt_chain_runs_mix_slot_idx on public.prompt_chain_runs (mix_id, mix_position, chain_id);
create index prompt_chain_step_runs_definition_idx on public.prompt_chain_step_runs (chain_id, step_id);
create index llm_responses_started_idx on public.llm_responses (started_at desc, id);

-- Browser roles have neither grants nor RLS policies for these tables.
-- The trusted server must verify the caller is a superadmin before using service_role.
do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'prompt_chains', 'prompt_chain_steps', 'prompt_chain_mixes', 'prompt_chain_mix_slots',
    'active_prompt_chain_mix', 'generation_requests', 'prompt_chain_runs',
    'prompt_chain_step_runs', 'llm_responses', 'generated_outputs'
  ]
  loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('revoke all on table public.%I from public, anon, authenticated, service_role', table_name);
    execute format('grant select, insert on table public.%I to service_role', table_name);
  end loop;
end;
$$;

-- Configuration versions, slots, and step definitions are append-only for the application role.
grant update on table public.generation_requests, public.prompt_chain_runs, public.prompt_chain_step_runs,
  public.llm_responses to service_role;
grant update (sidequest_id) on table public.generated_outputs to service_role;

-- Switch to a complete, newly versioned mix atomically. The server should
-- filter the update by the revision it read and increment it on success.
-- Each generation reads this row once and writes the selected mix_id into
-- generation_requests. Its subsequent runs use that recorded version.
revoke insert on table public.active_prompt_chain_mix from service_role;
grant update (mix_id, revision) on table public.active_prompt_chain_mix to service_role;

commit;
