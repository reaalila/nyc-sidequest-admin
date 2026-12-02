-- Review and test in isolation before approved installation.
-- Adds a function only; no table/column changes, data changes, or active-mix update.
begin;

create or replace function public.save_admin_active_sidequest_candidate(
  candidate_id uuid, actor_id uuid, edited_title text, edited_guide text, cover_photo jsonb
) returns table (sidequest_id uuid, is_published boolean, has_photo boolean)
language plpgsql security invoker set search_path = '' as $$
declare
  candidate record;
  saved public.sidequests%rowtype;
begin
  if actor_id is null or edited_title is null or edited_guide is null
    or pg_catalog.char_length(pg_catalog.btrim(edited_title)) not between 1 and 200
    or pg_catalog.char_length(pg_catalog.btrim(edited_guide)) not between 1 and 60000
    or (cover_photo is not null and pg_catalog.jsonb_typeof(cover_photo) <> 'object') then
    raise exception using errcode = '22023', message = 'Invalid candidate edit';
  end if;
  if not exists (select 1 from public.profiles p where p.id = actor_id and p.is_superadmin is true) then
    raise exception using errcode = '42501', message = 'Superadmin required';
  end if;

  select o.sidequest_id as linked_sidequest, r.user_request, a.user_prompt, a.model_identifier
    into candidate
    from public.generated_outputs o
    join public.prompt_chain_runs c on c.id = o.chain_run_id
    join public.generation_requests r on r.id = c.request_id and r.mix_id = c.mix_id
    join public.prompt_chain_mixes m on m.id = r.mix_id
    join public.llm_responses a on a.id = o.response_id and a.chain_run_id = c.id
    where o.id = candidate_id and r.requester_id = actor_id
      and r.request_constraints->>'mode' = 'admin_active_mix'
      and r.status in ('succeeded', 'partially_succeeded')
      and c.status = 'succeeded' and a.status = 'accepted'
      and exists (select 1 from public.itinerary_mix_entries e where e.mix_id = m.id and e.chain_id = c.chain_id)
    for update of o;
  if not found then
    raise exception using errcode = 'P0002', message = 'Candidate unavailable';
  end if;

  if candidate.linked_sidequest is not null then
    select s.* into strict saved from public.sidequests s
      where s.id = candidate.linked_sidequest and s.user_id = actor_id;
    return query select saved.id, saved.is_published, saved.photo is not null;
    return;
  end if;

  insert into public.sidequests (user_id, user_request, title, generated_guide, is_published, photo)
    values (actor_id, candidate.user_request, pg_catalog.btrim(edited_title), pg_catalog.btrim(edited_guide), false, cover_photo)
    returning * into saved;
  if saved.is_published is distinct from false then
    raise exception 'Candidate saves must be unpublished';
  end if;
  insert into public.sidequest_generation_prompts (sidequest_id, user_id, prompt, model_name)
    values (saved.id, actor_id, candidate.user_prompt, candidate.model_identifier);
  update public.generated_outputs o set sidequest_id = saved.id
    where o.id = candidate_id and o.sidequest_id is null;
  if not found then raise exception 'Candidate link was not saved'; end if;
  return query select saved.id, saved.is_published, saved.photo is not null;
end;
$$;

revoke execute on function public.save_admin_active_sidequest_candidate(uuid,uuid,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.save_admin_active_sidequest_candidate(uuid,uuid,text,text,jsonb) to service_role;
commit;
