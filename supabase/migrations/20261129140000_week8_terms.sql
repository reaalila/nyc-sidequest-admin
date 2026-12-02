begin;

create table public.term_types (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name = btrim(name) and char_length(name) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz
);

create unique index term_types_name_unique on public.term_types (lower(name));

create table public.terms (
  id uuid primary key default gen_random_uuid(),
  term_type_id uuid not null references public.term_types(id) on delete restrict,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 120),
  priority integer not null default 0 check (priority >= 0),
  definition text not null check (definition = btrim(definition) and char_length(definition) between 1 and 2000),
  example_sentence text not null check (example_sentence = btrim(example_sentence) and char_length(example_sentence) between 1 and 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz
);

create unique index terms_type_name_unique on public.terms (term_type_id, lower(name));
create index terms_name_id_idx on public.terms (name, id);
create index term_types_name_id_idx on public.term_types (name, id);

create function public.set_dictionary_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger terms_set_updated_at before update on public.terms
for each row execute function public.set_dictionary_updated_at();

create trigger term_types_set_updated_at before update on public.term_types
for each row execute function public.set_dictionary_updated_at();

alter table public.terms enable row level security;
alter table public.term_types enable row level security;
revoke all on public.terms, public.term_types from public, anon, authenticated, service_role;
grant select, delete on public.terms, public.term_types to service_role;
grant insert (name, term_type_id, priority, definition, example_sentence),
      update (name, term_type_id, priority, definition, example_sentence) on public.terms to service_role;
grant insert (name), update (name) on public.term_types to service_role;
revoke execute on function public.set_dictionary_updated_at() from public, anon, authenticated;

commit;
