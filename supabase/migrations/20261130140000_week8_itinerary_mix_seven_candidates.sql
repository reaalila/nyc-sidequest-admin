begin;

create or replace function public.manage_itinerary_mix(operation text, expected uuid, target uuid, requested_count integer)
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
    or (operation <> 'remove' and (requested_count is null or requested_count not between 1 and 7)) then
    raise exception using errcode = '23514', message = 'Invalid mix operation';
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

  if operation <> 'remove' and (
    select coalesce(sum(itinerary_count), 0) from public.itinerary_mix_entries
    where mix_id = prior.id and (operation = 'add' or id <> target)
  ) + requested_count > 7 then
    raise exception using errcode = '22023', message = 'Mix exceeds seven itinerary candidates';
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

create or replace function public.replace_itinerary_mix_style(
  operation text, expected uuid, target uuid, requested_count integer, replacement uuid
) returns uuid language plpgsql security definer set search_path = '' as $fn$
declare
  prior public.prompt_chain_mixes%rowtype;
  entry public.itinerary_mix_entries%rowtype;
  pinned_chain uuid;
  new_mix uuid;
begin
  -- Serialize with the existing style and mix editors.
  perform pg_catalog.pg_advisory_xact_lock(74193, 829);
  select * into strict prior from public.prompt_chain_mixes
    where slug = 'itinerary-admin-draft' order by version desc limit 1;
  if prior.id is distinct from expected then
    raise exception using errcode = '40001', message = 'The draft mix changed';
  end if;
  if operation is distinct from 'update' or requested_count is null
    or requested_count not between 1 and 7 or replacement is null then
    raise exception using errcode = '23514', message = 'Invalid replacement';
  end if;

  select * into strict entry from public.itinerary_mix_entries where mix_id = prior.id and id = target;
  if exists (select 1 from public.itinerary_mix_entries
    where mix_id = prior.id and style_id = replacement and id <> target) then
    raise exception using errcode = '23505', message = 'Style already in mix';
  end if;
  if (select coalesce(sum(itinerary_count), 0) from public.itinerary_mix_entries
    where mix_id = prior.id and id <> target) + requested_count > 7 then
    raise exception using errcode = '22023', message = 'Mix exceeds seven itinerary candidates';
  end if;

  if entry.style_id = replacement then
    pinned_chain := entry.chain_id;
  else
    select chain_id into strict pinned_chain from public.itinerary_styles
      where id = replacement and archived_at is null;
  end if;

  insert into public.prompt_chain_mixes (slug, version, name)
    values (prior.slug, prior.version + 1, prior.name) returning id into new_mix;
  insert into public.itinerary_mix_entries (mix_id, id, style_id, chain_id, itinerary_count, created_at)
    select new_mix, e.id,
      case when e.id = target then replacement else e.style_id end,
      case when e.id = target then pinned_chain else e.chain_id end,
      case when e.id = target then requested_count else e.itinerary_count end,
      e.created_at
    from public.itinerary_mix_entries e where e.mix_id = prior.id;

  insert into public.prompt_chain_mix_slots (mix_id, position, chain_id)
    select new_mix, row_number() over (order by e.created_at, e.id, output.number)::integer, e.chain_id
    from public.itinerary_mix_entries e cross join lateral generate_series(1, e.itinerary_count) as output(number)
    where e.mix_id = new_mix;
  return new_mix;
end;
$fn$;

-- Keep the existing archive guard and compare-and-set pointer workflow.
-- Reject over-limit revisions even when the pointer is updated outside Admin.
create or replace function public.enforce_itinerary_mix_activation_capacity()
returns trigger language plpgsql security definer set search_path = '' as $fn$
begin
  if (select count(*) from public.prompt_chain_mix_slots where mix_id = new.mix_id) not between 1 and 7
    or (select coalesce(sum(itinerary_count), 0) from public.itinerary_mix_entries where mix_id = new.mix_id) > 7 then
    raise exception using errcode = '22023', message = 'Active mix must contain one to seven itinerary candidates';
  end if;
  return new;
end;
$fn$;

drop trigger if exists enforce_itinerary_mix_activation_capacity on public.active_prompt_chain_mix;
create trigger enforce_itinerary_mix_activation_capacity
before insert or update of mix_id on public.active_prompt_chain_mix
for each row execute function public.enforce_itinerary_mix_activation_capacity();

revoke execute on function public.manage_itinerary_mix(text,uuid,uuid,integer),
  public.replace_itinerary_mix_style(text,uuid,uuid,integer,uuid),
  public.enforce_itinerary_mix_activation_capacity() from public, anon, authenticated;
grant execute on function public.manage_itinerary_mix(text,uuid,uuid,integer),
  public.replace_itinerary_mix_style(text,uuid,uuid,integer,uuid) to service_role;

commit;
