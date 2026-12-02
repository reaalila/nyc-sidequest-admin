begin;

-- Apply after the itinerary styles migration. This is an admin-only curated library.
create table public.sidequest_examples (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  request_text text not null check (char_length(btrim(request_text)) between 1 and 6000),
  neighborhood text check (char_length(btrim(neighborhood)) between 1 and 160),
  budget_usd numeric(9,2) check (budget_usd between 0 and 100000),
  duration_minutes integer check (duration_minutes between 1 and 10080),
  itinerary text not null check (char_length(btrim(itinerary)) between 1 and 12000),
  quality_notes text not null check (char_length(btrim(quality_notes)) between 1 and 4000),
  stops jsonb not null default '[]'::jsonb check (jsonb_typeof(stops) = 'array' and jsonb_array_length(stops) <= 12),
  style_id uuid references public.itinerary_styles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz
);
create index sidequest_examples_created_idx on public.sidequest_examples(created_at desc, id);
create index sidequest_examples_style_idx on public.sidequest_examples(style_id);

create function public.set_sidequest_example_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
create trigger sidequest_example_updated_at before update on public.sidequest_examples
for each row execute function public.set_sidequest_example_updated_at();

alter table public.sidequest_examples enable row level security;
revoke all on public.sidequest_examples from public, anon, authenticated, service_role;
grant select, delete on public.sidequest_examples to service_role;
grant insert (title, request_text, neighborhood, budget_usd, duration_minutes, itinerary, quality_notes, stops, style_id),
      update (title, request_text, neighborhood, budget_usd, duration_minutes, itinerary, quality_notes, stops, style_id)
      on public.sidequest_examples to service_role;
revoke execute on function public.set_sidequest_example_updated_at() from public, anon, authenticated;
commit;
