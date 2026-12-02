begin;
set local lock_timeout = '5s';

-- Existing UUIDs and foreign keys stay in place. Number existing rows once,
-- by creation time with the UUID as a deterministic tie-breaker.
do $$
declare
  registry text;
  next_id integer;
begin
  foreach registry in array array['llm_providers', 'llm_models']
  loop
    execute format('alter table public.%I add column display_id integer', registry);
    execute format(
      'with numbered as (
         select id, row_number() over (order by created_at, id)::integer as number
         from public.%1$I
       )
       update public.%1$I as entry set display_id = numbered.number
       from numbered where entry.id = numbered.id',
      registry
    );
    execute format('select coalesce(max(display_id), 0) + 1 from public.%I', registry) into next_id;
    execute format(
      'alter table public.%I alter column display_id set not null,
       add unique (display_id), add check (display_id > 0)',
      registry
    );
    execute format(
      'alter table public.%I alter column display_id add generated always as identity (start with %s)',
      registry, next_id
    );
  end loop;
end;
$$;

commit;
