begin;

-- Style definitions are separate from the active runtime pipeline.
create table public.itinerary_styles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  description text not null check (char_length(btrim(description)) between 1 and 800),
  chain_id uuid not null unique references public.prompt_chains(id) on delete restrict,
  created_at timestamptz not null default now(),
  archived_at timestamptz
);

-- A new draft revision records the membership and the chain IDs it pins.
-- The same entry UUID survives count changes and copies to new mix revisions.
create table public.itinerary_mix_entries (
  mix_id uuid not null references public.prompt_chain_mixes(id) on delete restrict,
  id uuid not null default gen_random_uuid(),
  style_id uuid not null references public.itinerary_styles(id) on delete restrict,
  chain_id uuid not null references public.prompt_chains(id) on delete restrict,
  itinerary_count integer not null check (itinerary_count between 1 and 10),
  created_at timestamptz not null default now(),
  primary key (mix_id, id),
  unique (mix_id, style_id)
);
create index itinerary_mix_entries_style_idx on public.itinerary_mix_entries(style_id);
create index itinerary_mix_entries_chain_idx on public.itinerary_mix_entries(chain_id);
-- Existing pipeline steps have no explicit temperature and retain NULL.
alter table public.prompt_chain_steps add column configured_temperature numeric
  check (configured_temperature between 0 and 2);

alter table public.itinerary_styles enable row level security;
alter table public.itinerary_mix_entries enable row level security;
revoke all on public.itinerary_styles, public.itinerary_mix_entries from public, anon, authenticated, service_role;
grant select on public.itinerary_styles, public.itinerary_mix_entries to service_role;

insert into public.prompt_chain_mixes (slug, version, name)
values ('itinerary-admin-draft', 1, 'Itinerary Mix draft');

create function public.manage_itinerary_style(operation text, target uuid, payload jsonb)
returns uuid language plpgsql security definer set search_path = '' as $fn$
declare
  existing public.itinerary_styles%rowtype;
  source public.prompt_chains%rowtype;
  new_style_id uuid;
  new_chain_id uuid;
  pipeline_slug text;
  next_version integer;
  edit_step uuid;
  draft_guidance text := btrim(payload->>'draft');
  review_guidance text := btrim(payload->>'review');
  draft_user constant text := $prompt$Original request:
{{user_request}}

Derived constraints (minutes and USD):
{{constraints}}

Return only a JSON object with title, tagline, and 2–3 stops. Each stop must have place, neighborhood, activity, durationMinutes, estimatedCostUsd, and walkMinutesToNext. Keep activities to 12–25 words, use realistic durations and costs, and set the final walkMinutesToNext to 0. Include walking in the total time.$prompt$;
  review_user constant text := $prompt$Original request:
{{user_request}}

Derived constraints (minutes and USD):
{{constraints}}

Exact draft to review:
{{draft_response}}

Return the corrected itinerary as JSON with the same fields. Check the stop order, actual walking allowances, total time and budget, and preferences from the original request.$prompt$;
begin
  perform pg_catalog.pg_advisory_xact_lock(74193, 829);
  if operation not in ('create', 'duplicate', 'update', 'archive', 'edit-step') or operation is null then
    raise exception using errcode = '22023', message = 'Invalid style operation';
  end if;

  if operation <> 'create' then
    select * into existing from public.itinerary_styles where id = target and archived_at is null;
    if not found then raise exception using errcode = 'P0002', message = 'Style not found'; end if;
  end if;

  if operation = 'update' then
    update public.itinerary_styles set slug = payload->>'slug', name = btrim(payload->>'name'),
      description = btrim(payload->>'description') where id = existing.id;
    return existing.id;
  end if;

  if operation = 'archive' then
    if exists (
      select 1 from public.itinerary_mix_entries e where e.style_id = existing.id and e.mix_id = (
        select id from public.prompt_chain_mixes where slug = 'itinerary-admin-draft' order by version desc limit 1
      )
    ) or exists (
      select 1 from public.prompt_chain_mix_slots s
      join public.prompt_chains c on c.id = s.chain_id
      where c.slug = 'itinerary-style-' || existing.id::text and (
        exists (select 1 from public.active_prompt_chain_mix a where a.mix_id = s.mix_id)
        or exists (select 1 from public.generation_requests r where r.mix_id = s.mix_id)
      )
    ) then
      raise exception using errcode = '23503', message = 'Style is referenced by a mix or generation';
    end if;
    update public.itinerary_styles set archived_at = now() where id = existing.id;
    return existing.id;
  end if;

  if operation = 'create' then
    select * into strict source from public.prompt_chains where slug = 'sidequest-itinerary' and version = 2;
    if draft_guidance is null or review_guidance is null or
       char_length(draft_guidance) not between 1 and 4000 or char_length(review_guidance) not between 1 and 4000 then
      raise exception using errcode = '22023', message = 'Both style instructions are required';
    end if;
    if (select array_agg(kind order by position) from public.prompt_chain_steps where chain_id = source.id)
       is distinct from array['llm','llm','code','code']::text[] then
      raise exception using errcode = '22023', message = 'Unexpected baseline workflow';
    end if;
  else
    select * into strict source from public.prompt_chains where id = existing.chain_id;
  end if;

  if operation = 'edit-step' then
    edit_step := (payload->>'step_id')::uuid;
    if not exists (select 1 from public.prompt_chain_steps where id = edit_step and chain_id = source.id and kind = 'llm') then
      raise exception using errcode = 'P0002', message = 'The previous step version is no longer current';
    end if;
    if coalesce(char_length(btrim(payload->>'system')),0) not between 1 and 8000 or
       coalesce(char_length(btrim(payload->>'user')),0) not between 1 and 8000 then
      raise exception using errcode = '22023', message = 'Both prompts are required';
    end if;
    new_style_id := existing.id;
    next_version := source.version + 1;
  else
    new_style_id := gen_random_uuid();
    next_version := 1;
  end if;
  pipeline_slug := 'itinerary-style-' || new_style_id::text;

  insert into public.prompt_chains (slug, version, name, description)
  values (pipeline_slug, next_version,
          case when operation = 'edit-step' then existing.name else btrim(payload->>'name') end,
          case when operation = 'edit-step' then existing.description else btrim(payload->>'description') end)
  returning id into new_chain_id;

  insert into public.prompt_chain_steps (chain_id, position, name, kind, provider_key, model_identifier, input_type,
    output_type, system_prompt_template, user_prompt_template, configured_temperature)
  select new_chain_id, position, name, kind, provider_key, model_identifier, input_type, output_type,
    case when id = edit_step then payload->>'system'
         when operation = 'create' and position = 1 then
           'Draft a realistic NYC SideQuest. Treat the original request and all constraints as mandatory. Avoid unverified availability claims.'
           || E'\n\nStyle instructions:\n' || draft_guidance
         when operation = 'create' and position = 2 then
           'Review and refine the exact draft. Correct budget, timing, travel practicality and preference issues. Do not invent live information.'
           || E'\n\nStyle review:\n' || review_guidance
         else system_prompt_template end,
    case when id = edit_step then payload->>'user'
         when operation = 'create' and position = 1 then draft_user
         when operation = 'create' and position = 2 then review_user
         else user_prompt_template end,
    configured_temperature
  from public.prompt_chain_steps where chain_id = source.id order by position;

  if operation = 'edit-step' then
    update public.itinerary_styles set chain_id = new_chain_id where id = existing.id;
  else
    insert into public.itinerary_styles (id, slug, name, description, chain_id)
    values (new_style_id, payload->>'slug', btrim(payload->>'name'), btrim(payload->>'description'), new_chain_id);
  end if;
  return new_style_id;
end;
$fn$;

create function public.manage_itinerary_mix(operation text, expected uuid, target uuid, requested_count integer)
returns uuid language plpgsql security definer set search_path = '' as $fn$
declare
  prior public.prompt_chain_mixes%rowtype;
  new_mix uuid;
  style_chain uuid;
begin
  perform pg_catalog.pg_advisory_xact_lock(74193, 829);
  select * into strict prior from public.prompt_chain_mixes where slug = 'itinerary-admin-draft' order by version desc limit 1;
  if prior.id is distinct from expected then
    raise exception using errcode = '40001', message = 'The draft mix changed';
  end if;
  if operation not in ('add', 'update', 'remove') or operation is null or target is null
    or (operation <> 'remove' and (requested_count is null or requested_count not between 1 and 10)) then
    raise exception using errcode = '22023', message = 'Invalid mix operation';
  end if;
  if operation = 'add' then
    select chain_id into style_chain from public.itinerary_styles where id = target and archived_at is null;
    if not found then raise exception using errcode = 'P0002', message = 'Style not found'; end if;
    if exists (select 1 from public.itinerary_mix_entries where mix_id = prior.id and style_id = target) then
      raise exception using errcode = '23505', message = 'Style already in mix';
    end if;
  elsif not exists (select 1 from public.itinerary_mix_entries where mix_id = prior.id and id = target) then
    raise exception using errcode = 'P0002', message = 'Entry not found';
  end if;

  insert into public.prompt_chain_mixes (slug, version, name) values (prior.slug, prior.version + 1, prior.name) returning id into new_mix;
  insert into public.itinerary_mix_entries (mix_id, id, style_id, chain_id, itinerary_count, created_at)
  select new_mix, id, style_id, chain_id,
         case when operation = 'update' and id = target then requested_count else itinerary_count end, created_at
  from public.itinerary_mix_entries where mix_id = prior.id and not (operation = 'remove' and id = target);
  if operation = 'add' then
    insert into public.itinerary_mix_entries (mix_id, style_id, chain_id, itinerary_count)
    values (new_mix, target, style_chain, requested_count);
  end if;

  insert into public.prompt_chain_mix_slots (mix_id, position, chain_id)
  select new_mix, row_number() over (order by e.created_at, e.id, output.number)::integer, e.chain_id
  from public.itinerary_mix_entries e cross join lateral generate_series(1, e.itinerary_count) as output(number)
  where e.mix_id = new_mix;
  return new_mix;
end;
$fn$;

revoke execute on function public.manage_itinerary_style(text,uuid,jsonb), public.manage_itinerary_mix(text,uuid,uuid,integer)
  from public, anon, authenticated;
grant execute on function public.manage_itinerary_style(text,uuid,jsonb), public.manage_itinerary_mix(text,uuid,uuid,integer)
  to service_role;

commit;
