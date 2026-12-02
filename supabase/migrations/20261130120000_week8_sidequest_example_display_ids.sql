begin;
set local lock_timeout = '5s';

alter table public.sidequest_examples add column display_id integer;

-- Backfill once without marking existing curated content as edited.
alter table public.sidequest_examples disable trigger sidequest_example_updated_at;
with numbered as (
  select id, row_number() over (order by created_at, id)::integer as number
  from public.sidequest_examples
)
update public.sidequest_examples as example
set display_id = numbered.number
from numbered
where example.id = numbered.id;
alter table public.sidequest_examples enable trigger sidequest_example_updated_at;

alter table public.sidequest_examples
  alter column display_id set not null,
  add unique (display_id),
  add check (display_id > 0);

do $$
declare
  next_id integer;
begin
  select coalesce(max(display_id), 0) + 1 into next_id from public.sidequest_examples;
  execute format(
    'alter table public.sidequest_examples alter column display_id add generated always as identity (start with %s no cycle)',
    next_id
  );
end;
$$;

commit;
