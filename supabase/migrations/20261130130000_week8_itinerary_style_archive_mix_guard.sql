begin;

-- The Admin action requires the active-only entry point, so it fails closed
-- until this migration is installed.
create or replace function public.archive_itinerary_style_if_unused_in_active_mix(target uuid)
returns uuid language plpgsql security definer set search_path = '' set lock_timeout = '5s' as $fn$
declare
  active_mix uuid;
  current_chain uuid;
begin
  perform pg_catalog.pg_advisory_xact_lock(74193, 829);
  -- Serialize the active-membership check with updates to the actual pointer.
  select mix_id into strict active_mix from public.active_prompt_chain_mix
    where singleton = true for update;
  lock table public.itinerary_mix_entries, public.prompt_chain_mix_slots in share mode;
  select chain_id into strict current_chain from public.itinerary_styles
    where id = target and archived_at is null for update;

  if exists (select 1 from public.itinerary_mix_entries e where e.mix_id = active_mix and e.style_id = target)
    or exists (
      select 1 from public.prompt_chains c
      where (c.id = current_chain or c.slug = 'itinerary-style-' || target::text)
        and (exists (select 1 from public.itinerary_mix_entries e where e.mix_id = active_mix and e.chain_id = c.id)
          or exists (select 1 from public.prompt_chain_mix_slots s where s.mix_id = active_mix and s.chain_id = c.id))
    ) then
    raise exception using errcode = '23503', message = 'Style is used in the active itinerary mix';
  end if;

  update public.itinerary_styles set archived_at = pg_catalog.now() where id = target;
  return target;
end;
$fn$;

-- Saved drafts and history can keep their references. Block activation of a
-- revision that contains an archived style, even if archival raced the UI check.
create or replace function public.reject_archived_itinerary_styles_on_activation()
returns trigger language plpgsql security definer set search_path = '' set lock_timeout = '5s' as $fn$
declare
  archived timestamptz;
begin
  for archived in
    select st.archived_at from public.itinerary_styles st
    where exists (
      select 1 from public.itinerary_mix_entries e
      where e.mix_id = new.mix_id and e.style_id = st.id
    ) or exists (
      select 1 from public.prompt_chains c
      where (c.id = st.chain_id or c.slug = 'itinerary-style-' || st.id::text)
        and (exists (select 1 from public.itinerary_mix_entries e where e.mix_id = new.mix_id and e.chain_id = c.id)
          or exists (select 1 from public.prompt_chain_mix_slots s where s.mix_id = new.mix_id and s.chain_id = c.id))
    )
    for share of st
  loop
    if archived is not null then
      raise exception using errcode = '23503', message = 'Mix includes an archived itinerary style';
    end if;
  end loop;
  return new;
end;
$fn$;

drop trigger if exists reject_archived_itinerary_styles_on_activation on public.active_prompt_chain_mix;
create trigger reject_archived_itinerary_styles_on_activation
before insert or update of mix_id on public.active_prompt_chain_mix
for each row execute function public.reject_archived_itinerary_styles_on_activation();

-- Keep both previous service-only signatures aligned with the new rule.
create or replace function public.archive_unused_itinerary_style(target uuid)
returns uuid language sql security invoker set search_path = '' as $fn$
  select public.archive_itinerary_style_if_unused_in_active_mix(target)
$fn$;

create or replace function public.archive_itinerary_style_if_unused_in_mix(target uuid)
returns uuid language sql security invoker set search_path = '' as $fn$
  select public.archive_itinerary_style_if_unused_in_active_mix(target)
$fn$;

revoke execute on function public.reject_archived_itinerary_styles_on_activation(),
  public.archive_itinerary_style_if_unused_in_active_mix(uuid),
  public.archive_itinerary_style_if_unused_in_mix(uuid),
  public.archive_unused_itinerary_style(uuid) from public, anon, authenticated;
grant execute on function public.archive_itinerary_style_if_unused_in_active_mix(uuid),
  public.archive_itinerary_style_if_unused_in_mix(uuid),
  public.archive_unused_itinerary_style(uuid) to service_role;
commit;
