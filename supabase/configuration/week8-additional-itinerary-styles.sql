-- Apply only in an approved target after the itinerary styles schema and default V2 are present.
-- Runs atomically; existing style slugs, including archived styles, are preserved.
begin;
do $$
declare
  definition jsonb;
begin
  perform pg_catalog.pg_advisory_xact_lock(74193, 829);
  for definition in select value from jsonb_array_elements($styles$[
    {
      "slug": "entertainment-and-nightlife",
      "name": "Entertainment & Nightlife",
      "description": "Discover live music, comedy shows, concerts, theater, movies, dancing, and evening entertainment throughout NYC.",
      "draft": "Plan an entertainment-focused outing using relevant theaters, cinemas, music venues, comedy spaces or dancing destinations. Fit the original budget, timing, neighborhood and preferences, including age or accessibility requirements. Use known venues and conditional programming suggestions. Never invent a show, schedule, hours, ticket availability or admission price.",
      "review": "Retain suitable stops and check the actual draft against budget, time, geography and entertainment preferences. Remove claims about unverified schedules, opening hours, ticket availability, age requirements or prices. Keep estimates explicit and recommend confirming event details without implying they are available."
    },
    {
      "slug": "shopping-and-markets",
      "name": "Shopping & Markets",
      "description": "Explore vintage stores, thrift shops, flea markets, bookstores, record stores, boutiques, and independent specialty shops throughout NYC.",
      "draft": "Build a practical route around independent shopping, browsing and discovery, such as vintage shops, bookstores, record stores, boutiques or markets. Follow the requested neighborhood, time and budget. Do not assume purchases are required. Distinguish free browsing from optional purchases and avoid unverified market schedules, opening hours and inventory claims.",
      "review": "Preserve suitable stops while checking for a varied and geographically coherent route. Flag uncertain market schedules or inventory instead of guaranteeing them. Keep browsing free unless a real fee is known and distinguish optional spending from required costs."
    }
  ]$styles$::jsonb)
  loop
    if not exists (select 1 from public.itinerary_styles where slug = definition->>'slug') then
      perform public.manage_itinerary_style('create', null, definition);
    end if;
  end loop;
end;
$$;
commit;
