-- Apply only after the itinerary styles migration. This does not modify any mix.
begin;

select public.manage_itinerary_style('create', null, jsonb_build_object(
  'slug', 'budget-friendly', 'name', 'Budget-Friendly Adventures',
  'description', 'Affordable NYC outings featuring free activities and low-cost experiences.',
  'draft', 'Start with free attractions, public spaces and student-friendly low-cost activities. Prefer the best affordable combination over paid add-ons. Never exceed the user''s budget, including expected admission and purchases.',
  'review', 'Recalculate the total estimated spend. Replace unnecessary paid stops with suitable free or low-cost options and reject any combination that exceeds the stated budget. Do not assume discounts or free admission at a paid venue.'
));
select public.manage_itinerary_style('create', null, jsonb_build_object(
  'slug', 'hidden-gems', 'name', 'Hidden Gems',
  'description', 'Discover lesser-known spots, independent businesses, and unique local experiences.',
  'draft', 'Build around distinctive neighborhood experiences, small independent businesses and lesser-known local places. Avoid defaulting to major tourist attractions. Use specific, credible places that respect the original preferences.',
  'review', 'Look for generic tourist stops and replace them with distinctive nearby alternatives where appropriate. Confirm the revised route still respects the user''s preferences, budget and available time.'
));
select public.manage_itinerary_style('create', null, jsonb_build_object(
  'slug', 'food-and-coffee', 'name', 'Food & Coffee',
  'description', 'Explore cafés, bakeries, restaurants, and food experiences around NYC.',
  'draft', 'Build a coherent food outing around cafés, coffee, bakeries, desserts or affordable meals. Respect all dietary restrictions and the time and budget available. Avoid assuming a specific menu item or allergen-safe preparation.',
  'review', 'Check dietary constraints against each stop, remove incompatible suggestions, and revisit the total cost and time. Phrase uncertain dietary accommodations as items to confirm with the venue.'
));
select public.manage_itinerary_style('create', null, jsonb_build_object(
  'slug', 'arts-and-culture', 'name', 'Arts & Culture',
  'description', 'Discover museums, galleries, exhibitions, and creative activities.',
  'draft', 'Create a culturally coherent visit around museums, galleries, creative spaces or cultural landmarks that fit the user''s interests. Prefer permanent collections or activities independent of temporary programming. Keep admission estimates within budget.',
  'review', 'Remove claims that temporary exhibitions, performances or events are available unless verified information was supplied. Recheck admissions, route practicality and alignment with the user''s cultural interests.'
));
select public.manage_itinerary_style('create', null, jsonb_build_object(
  'slug', 'parks-and-outdoors', 'name', 'Parks & Outdoors',
  'description', 'Explore parks, waterfronts, gardens, and scenic walking routes.',
  'draft', 'Build a geographically coherent outdoor route around parks, gardens, waterfronts or scenic public paths. Keep walking realistic and within the user''s stated limits. Do not imply knowledge of live weather, current openings or access restrictions.',
  'review', 'Recalculate walking and total time, remove detours or backtracking, and flag uncertain access or opening information without claiming current conditions. Respect the user''s pace and walking limit.'
));

commit;
