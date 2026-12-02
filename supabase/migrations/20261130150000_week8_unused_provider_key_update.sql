begin;
set local lock_timeout = '5s';

-- Keep direct table grants unchanged. Only this scoped operation may rename a key.
create function public.update_unused_llm_provider_key(
  p_id uuid, p_name text, p_provider_key text, p_actor uuid
) returns uuid
language plpgsql security definer set search_path = '' set lock_timeout = '5s' as $$
declare
  old_key text;
begin
  if p_provider_key is null or p_provider_key !~ '^[a-z][a-z0-9_-]{0,63}$'
     or p_actor is null then
    raise exception using errcode = '22023', message = 'Invalid provider key or actor';
  end if;

  -- Serialize the usage check with writes to tables that can introduce references.
  lock table public.llm_models, public.prompt_chain_steps, public.llm_responses in share mode;

  select provider_key into old_key from public.llm_providers where id = p_id for update;
  if not found then
    return null;
  end if;

  if exists (select 1 from public.llm_providers where provider_key = p_provider_key and id <> p_id) then
    raise exception using errcode = '23505', message = 'Provider key is already registered';
  end if;

  if old_key <> p_provider_key and (
    exists (select 1 from public.llm_models where provider_id = p_id)
    or exists (select 1 from public.prompt_chain_steps where provider_key in (old_key, p_provider_key))
    or exists (select 1 from public.llm_responses where provider_key in (old_key, p_provider_key))
  ) then
    raise exception using errcode = '23503', message = 'Provider key is referenced by an existing record';
  end if;

  update public.llm_providers set
    name = p_name, provider_key = p_provider_key, modified_at = now(), modified_by = p_actor
  where id = p_id;
  return p_id;
end;
$$;

revoke all on function public.update_unused_llm_provider_key(uuid, text, text, uuid)
  from public, anon, authenticated;
grant execute on function public.update_unused_llm_provider_key(uuid, text, text, uuid)
  to service_role;

commit;
