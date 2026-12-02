import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

export const REQUEST_PAGE_SIZE = 20;
export const GENERATION_REQUEST_PAGE_SIZE = 10;
export const REQUEST_UUID = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

type SearchParams = Record<string, string | string[] | undefined>;
type RequestFilters = { search: string; page: number };
export type Requester = { id: string; first_name: string | null; last_name: string | null };
type RequestSummary = { id: string; requester_id: string | null; started_at: string };

export type RequestStep = {
  id: string;
  definition: { name: string; position: number };
};

export type ModelAttempt = {
  id: string;
  step_run_id: string;
  attempt_number: number;
  started_at: string;
  status: string;
  model_identifier: string;
  system_prompt: string | null;
  user_prompt: string | null;
  response_text: string | null;
  processing_ms: number | null;
  model: { name: string } | null;
};

export type RequestRun = {
  id: string;
  mix_position: number;
  chain_id: string;
  steps: RequestStep[];
  attempts: ModelAttempt[];
};

type RequestDetail = RequestSummary & {
  user_request: string;
  mix_id: string;
  status: string;
  runs: RequestRun[];
};

type RequestDetailRow = Omit<RequestDetail, "runs"> & {
  runs: (Omit<RequestRun, "steps" | "attempts"> & {
    steps: (RequestStep & { attempts: ModelAttempt[] })[];
  })[];
};

export function parseRequestFilters(params: SearchParams): RequestFilters {
  const rawPage = params.page;
  const page = typeof rawPage === "string" && /^\d{1,7}$/.test(rawPage)
    ? Math.max(1, Number(rawPage))
    : 1;
  return {
    search: typeof params.q === "string" ? params.q.trim().slice(0, 120) : "",
    page,
  };
}

export function requestListHref(filters: RequestFilters, page = filters.page) {
  const query = new URLSearchParams();
  if (filters.search) query.set("q", filters.search);
  if (page > 1) query.set("page", String(page));
  const search = query.toString();
  return search ? `/generation-requests?${search}` : "/generation-requests";
}

const profileColumns = "id,first_name,last_name";
const literalSearch = (value: string) => JSON.stringify(value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));

export function requesterName(profile?: Requester) {
  return [profile?.first_name, profile?.last_name].filter(Boolean).join(" ");
}

export async function getRequesters(admin: SupabaseClient, requesterIds: (string | null)[]) {
  const ids = [...new Set(requesterIds.filter((id): id is string => Boolean(id)))];
  if (!ids.length) return new Map<string, Requester>();
  const { data, error } = await admin.from("profiles").select(profileColumns).in("id", ids)
    .overrideTypes<Requester[], { merge: false }>();
  if (error || !data) throw new Error("Unable to load request profiles.");
  return new Map(data.map((profile) => [profile.id, profile]));
}

async function findRequesterIds(admin: SupabaseClient, value: string) {
  const pattern = literalSearch(value);
  const split = value.indexOf(" ");
  const fullName = split > 0
    ? `,and(first_name.imatch.${literalSearch(value.slice(0, split))},last_name.imatch.${literalSearch(value.slice(split + 1).trim())})` : "";
  const ids: string[] = [];
  const batchSize = 500;
  for (let offset = 0; ; offset += batchSize) {
    const { data, error } = await admin.from("profiles").select("id")
      .or(`first_name.imatch.${pattern},last_name.imatch.${pattern}${fullName}`)
      .order("id").range(offset, offset + batchSize - 1);
    if (error || !data) throw new Error("Unable to search request profiles.");
    ids.push(...data.map(({ id }) => id as string).filter((id) => REQUEST_UUID.test(id)));
    if (data.length < batchSize) return ids;
  }
}

export function requestUuidPrefixBounds(value: string) {
  const prefix = value.trim().toLowerCase().replace(/…$/, "");
  const shape = "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx";
  if (!/^[a-f0-9][a-f0-9-]*$/.test(prefix) || prefix.length >= shape.length ||
    [...prefix].some((char, index) => (char === "-") !== (shape[index] === "-"))) return null;

  // Compare UUIDs directly by filling the remaining positions of the prefix.
  const tail = shape.slice(prefix.length);
  return { lower: prefix + tail.replaceAll("x", "0"), upper: prefix + tail.replaceAll("x", "f") };
}

export async function listGenerationRequests(admin: SupabaseClient, filters: RequestFilters) {
  const offset = (filters.page - 1) * GENERATION_REQUEST_PAGE_SIZE;
  const query = admin.from("generation_requests")
    .select("id, requester_id, started_at", { count: "exact" });
  if (REQUEST_UUID.test(filters.search)) {
    query.or(`id.eq.${filters.search},requester_id.eq.${filters.search}`);
  } else if (filters.search) {
    const filtersForSearch: string[] = [];
    const bounds = requestUuidPrefixBounds(filters.search);
    if (bounds) {
      const { lower, upper } = bounds;
      for (const column of ["id", "requester_id"]) {
        filtersForSearch.push(`and(${column}.gte.${lower},${column}.lte.${upper})`);
      }
    }
    const ids = await findRequesterIds(admin, filters.search);
    if (ids.length) filtersForSearch.push(`requester_id.in.(${ids.join(",")})`);
    if (filtersForSearch.length) query.or(filtersForSearch.join(","));
    else query.is("id", null); // No profile or ID match. Still return an exact count.
  }

  const { data, count, error } = await query.order("started_at", { ascending: false })
    .order("id", { ascending: true })
    .range(offset, offset + GENERATION_REQUEST_PAGE_SIZE - 1)
    .overrideTypes<RequestSummary[], { merge: false }>();
  if (filters.page > 1 && (error?.code === "PGRST103" || (!error && count !== null && offset >= count))) {
    return { rows: [], count: count ?? 0, outOfRange: true };
  }
  if (error || data === null || count === null) {
    console.error("Unable to list generation requests", { code: error?.code });
    throw new Error("Unable to load generation requests.");
  }
  return { rows: data, count, outOfRange: false };
}

export async function getGenerationRequest(admin: SupabaseClient, id: string) {
  const { data, error } = await admin.from("generation_requests")
    .select(`
      id, requester_id, user_request, mix_id, status, started_at,
      runs:prompt_chain_runs(
        id, mix_position, chain_id,
        steps:prompt_chain_step_runs(
          id, definition:prompt_chain_steps(name, position),
          attempts:llm_responses(
            id, step_run_id, attempt_number, status, started_at,
            model_identifier, system_prompt, user_prompt, response_text, processing_ms, model:llm_models(name)
          )
        )
      )
    `)
    .eq("id", id)
    .order("mix_position", { referencedTable: "runs" })
    .maybeSingle()
    .overrideTypes<RequestDetailRow, { merge: false }>();
  if (error) {
    console.error("Unable to load generation request", {
      code: error.code,
    });
    throw new Error("Unable to load the generation request.");
  }
  if (!data) return null;
  return {
    ...data,
    runs: data.runs.map((run) => {
      const attempts: ModelAttempt[] = [];
      const steps = run.steps.map(({ attempts: stepAttempts, ...step }) => {
        attempts.push(...stepAttempts);
        return step;
      });
      return { ...run, steps, attempts };
    }),
  } satisfies RequestDetail;
}

export async function getRequestItineraryStyles(admin: SupabaseClient, mixId: string, chainIds: string[]) {
  const names = new Map<string, string>();
  if (!chainIds.length) return names;
  const { data, error } = await admin.from("itinerary_mix_entries")
    .select("chain_id,style:itinerary_styles(name)").eq("mix_id", mixId).in("chain_id", [...new Set(chainIds)])
    .overrideTypes<{ chain_id: string; style: { name: string } | null }[], { merge: false }>();
  if (error && !["PGRST205", "42P01"].includes(error.code)) throw new Error("Unable to load recorded itinerary styles.");
  for (const entry of data ?? []) if (entry.style?.name) names.set(entry.chain_id, entry.style.name);
  return names;
}
