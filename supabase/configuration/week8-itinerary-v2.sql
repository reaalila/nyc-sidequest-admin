-- Optional one-time configuration for a test database after the Week 8 migration.
-- This transaction creates a selectable mix. It does not activate the mix.
-- A duplicate version fails atomically rather than rewriting an existing definition.
begin;

with chain as (
  insert into public.prompt_chains (slug, version, name, description)
  values (
    'sidequest-itinerary', 2, 'SideQuest itinerary',
    'Generate a draft with Gemini, refine it with a second Gemini call, then validate and format locally'
  )
  returning id
),
steps as (
  insert into public.prompt_chain_steps
    (chain_id, position, name, kind, provider_key, model_identifier, input_type, output_type)
  select chain.id, step.*
  from chain
  cross join (values
    (1, 'Generate itinerary draft', 'llm', 'google', 'gemini-3.5-flash-lite', 'text', 'json'),
    (2, 'Review and refine itinerary', 'llm', 'google', 'gemini-3.5-flash-lite', 'text', 'json'),
    (3, 'Parse and validate itinerary', 'code', null, null, 'text', 'json'),
    (4, 'Format draft', 'code', null, null, 'json', 'text')
  ) as step(position, name, kind, provider_key, model_identifier, input_type, output_type)
),
mix as (
  insert into public.prompt_chain_mixes (slug, version, name)
  values ('sidequest-default', 2, 'Single SideQuest itinerary with Gemini review')
  returning id
)
insert into public.prompt_chain_mix_slots (mix_id, position, chain_id)
select mix.id, 1, chain.id
from mix cross join chain;

commit;
