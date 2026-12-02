import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { REQUEST_UUID, requestUuidPrefixBounds } from "./generation-requests";

export const PROMPT_CHAIN_PAGE_SIZE = 15;
export const LLM_RESPONSE_PAGE_SIZE = 15;
export const RESPONSE_STATUSES = ["running", "accepted", "provider_error", "parse_error", "validation_error", "interrupted"];

type SearchParams = Record<string, string | string[] | undefined>;
type Filters = { q: string; status: string; run: string; retries: boolean; page: number };
type Timing = { id: string; status: string; started_at: string; finished_at: string | null };
type Failure = { error_code: string | null; error_message: string | null };
type Output = { id: string; title: string; sidequest_id: string | null; created_at: string };
type StepDefinition = {
  id: string; name: string; position: number; kind: string;
  provider_key: string | null; model_identifier: string | null;
  input_type: string; output_type: string;
  system_prompt_template: string | null; user_prompt_template: string | null;
};
type Definition = { id: string; slug: string; name: string; version: number; description: string | null; definitions: StepDefinition[] };
type ResponseCore = Timing & {
  attempt_number: number; provider_key: string; model_identifier: string;
  response_text: string | null; processing_ms: number | null;
};
export type ResponseRow = ResponseCore & {
  chain_run_id: string;
  step: { execution_number: number; definition: { position: number; name: string }; run: { request_id: string } };
};
export type ResponseDetail = ResponseRow & Failure & {
  system_prompt: string | null; user_prompt: string; request_config: unknown;
  actual_input: unknown; actual_output: unknown; model_version: string | null;
  provider_response_id: string | null;
  response_metadata: unknown;
  itineraryStyle: string | null;
  step: ResponseRow["step"] & { run: { request_id: string; mix_id: string; chain_id: string; request: { requester_id: string | null } } };
};
type LocalAttempt = ResponseCore & { temperature: unknown };
type RunBase = Timing & Failure & {
  request: { id: string; user_request: string };
};
type ChainListRow = { id: string; started_at: string; request_id: string };
type ChainDetail = RunBase & {
  mix_id: string; chain_id: string; mix_position: number;
  request: RunBase["request"] & { requester_id: string | null };
  slot: { chain: Definition };
  output: (Output & { rendered_guide: string; saved: SavedSidequest | null }) | null;
  steps: (Timing & Failure & {
    execution_number: number;
    definition: Pick<StepDefinition, "name" | "position" | "kind" | "model_identifier" | "input_type" | "output_type">;
    attempts: LocalAttempt[];
  })[];
};

type SavedSidequest = {
  id: string; user_id: string; is_published: boolean; photo: unknown;
};

type Profile = { id: string; first_name: string | null; last_name: string | null };

export function parseLlmFilters(params: SearchParams, statuses: string[]): Filters {
  const page = typeof params.page === "string" && /^\d{1,7}$/.test(params.page) ? Math.max(1, Number(params.page)) : 1;
  return {
    q: typeof params.q === "string" ? params.q.trim().slice(0, 120) : "",
    status: typeof params.status === "string" && statuses.includes(params.status) ? params.status : "",
    run: typeof params.run === "string" && REQUEST_UUID.test(params.run) ? params.run : "",
    retries: params.attempt === "retry",
    page,
  };
}

export function llmListHref(path: string, filters: Filters, page = filters.page) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries({
    q: filters.q, status: filters.status, run: filters.run,
    attempt: filters.retries ? "retry" : "", page: page > 1 ? String(page) : "",
  })) if (value) query.set(key, value);
  return query.size ? `${path}?${query}` : path;
}

function literalPattern(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function queryError(operation: string, error: { code?: string } | null): never {
  const code = error?.code;
  console.error(operation, { code: code && /^(?:[A-Z0-9]{5}|PGRST\d{3})$/.test(code) ? code : undefined });
  throw new Error("Unable to read LLM history.");
}

function pageResult<T>(operation: string, result: { data: T[] | null; error: { code?: string } | null; count: number | null }, offset: number) {
  const { data, error, count } = result;
  if (offset > 0 && (error?.code === "PGRST103" || (!error && count !== null && offset >= count))) {
    return { rows: [] as T[], count: count ?? 0, outOfRange: true };
  }
  if (error || data === null || count === null) return queryError(operation, error);
  return { rows: data, count, outOfRange: false };
}

const definitionColumns = "id,name,position,kind,provider_key,model_identifier,input_type,output_type,system_prompt_template,user_prompt_template";
const chainColumns = "id,slug,name,version,description";
const timingColumns = "id,status,started_at,finished_at";
const failureColumns = "error_code,error_message";
const attemptColumns = `${timingColumns},attempt_number,provider_key,model_identifier,response_text,processing_ms`;
const responseContext = "step:prompt_chain_step_runs(definition:prompt_chain_steps(id),run:prompt_chain_runs(request_id,request:generation_requests(requester_id)))";
const outputColumns = "id,title,sidequest_id,created_at";

export async function listChainRuns(admin: SupabaseClient, { q, page }: Pick<Filters, "q" | "page">) {
  const offset = (page - 1) * PROMPT_CHAIN_PAGE_SIZE;
  const term = q.trim().replace(/…$/, "");
  const query = admin.from("prompt_chain_runs").select("id,started_at,request_id", { count: "exact" });
  if (REQUEST_UUID.test(term)) {
    query.or(`id.eq.${term},request_id.eq.${term}`);
  } else if (term) {
    const bounds = requestUuidPrefixBounds(term);
    if (!bounds) return { rows: [], count: 0, outOfRange: offset > 0 };
    const { lower, upper } = bounds;
    query.or(`and(id.gte.${lower},id.lte.${upper}),and(request_id.gte.${lower},request_id.lte.${upper})`);
  }
  const result = await query.order("started_at", { ascending: false }).order("id")
    .range(offset, offset + PROMPT_CHAIN_PAGE_SIZE - 1).overrideTypes<ChainListRow[], { merge: false }>();
  return pageResult("Unable to load LLM chain executions", result, offset);
}

export async function getChainRun(admin: SupabaseClient, id: string) {
  const { data, error } = await admin.from("prompt_chain_runs").select(`
    ${timingColumns},${failureColumns},mix_id,chain_id,mix_position,request:generation_requests(id,user_request,requester_id),
    slot:prompt_chain_mix_slots(chain:prompt_chains(${chainColumns},definitions:prompt_chain_steps(${definitionColumns}))),
    output:generated_outputs(${outputColumns},rendered_guide,saved:sidequests(id,user_id,is_published,photo)),
    steps:prompt_chain_step_runs(
      ${timingColumns},${failureColumns},execution_number,
      definition:prompt_chain_steps(name,position,kind,model_identifier,input_type,output_type),
      attempts:llm_responses(${attemptColumns},temperature:request_config->temperature)
    )
  `).eq("id", id)
    .order("started_at", { referencedTable: "steps" })
    .order("execution_number", { referencedTable: "steps" })
    .order("id", { referencedTable: "steps" })
    .maybeSingle().overrideTypes<ChainDetail, { merge: false }>();
  if (error) return queryError("Unable to load LLM chain execution", error);
  if (data?.slot?.chain.slug.startsWith("itinerary-style-")) {
    const itineraryStyle = await getRecordedItineraryStyle(admin, data.mix_id, data.chain_id);
    return { ...data, itineraryStyle };
  }
  return data;
}

type ResponseListEntry = {
  id: string; started_at: string; llm_model_id: string | null; request_id: string;
  requester_id: string | null; step_id: string; chain_run_id: string; response_excerpt: string | null;
};

export async function listLlmResponses(admin: SupabaseClient, filters: Filters) {
  const offset = (filters.page - 1) * LLM_RESPONSE_PAGE_SIZE;
  const query = admin.from("llm_response_registry_list")
    .select("id,started_at,llm_model_id,request_id,requester_id,step_id,chain_run_id,response_excerpt", { count: "exact" });
  if (filters.status) query.eq("status", filters.status);
  if (filters.run) query.eq("chain_run_id", filters.run);
  if (filters.retries) query.gt("attempt_number", 1);
  if (filters.q) {
    const quoted = JSON.stringify(literalPattern(filters.q.replace(/…$/, "")));
    query.or(`response_text.imatch.${quoted},user_prompt.imatch.${quoted},system_prompt.imatch.${quoted},associated_ids.imatch.${quoted}`);
  }
  const result = await query.order("started_at", { ascending: false }).order("id")
    .range(offset, offset + LLM_RESPONSE_PAGE_SIZE - 1).overrideTypes<ResponseListEntry[], { merge: false }>();
  if (result.error?.code !== "PGRST205" && result.error?.code !== "42P01") {
    return { ...pageResult("Unable to load LLM responses", result, offset), registryReady: true };
  }

  // Existing responses remain browsable before the registry migration is approved.
  const legacy = admin.from("llm_responses").select(`id,started_at,chain_run_id,response_text,${responseContext}`, { count: "exact" });
  if (filters.status) legacy.eq("status", filters.status);
  if (filters.run) legacy.eq("chain_run_id", filters.run);
  if (filters.retries) legacy.gt("attempt_number", 1);
  if (REQUEST_UUID.test(filters.q)) legacy.or(`id.eq.${filters.q},chain_run_id.eq.${filters.q},step_run_id.eq.${filters.q}`);
  else if (filters.q) {
    const quoted = JSON.stringify(literalPattern(filters.q));
    const matches = [`response_text.imatch.${quoted}`, `user_prompt.imatch.${quoted}`, `system_prompt.imatch.${quoted}`];
    const bounds = requestUuidPrefixBounds(filters.q);
    if (bounds) {
      const { lower, upper } = bounds;
      for (const column of ["id", "chain_run_id", "step_run_id"]) {
        matches.push(`and(${column}.gte.${lower},${column}.lte.${upper})`);
      }
    }
    legacy.or(matches.join(","));
  }
  type LegacyRow = { id: string; started_at: string; chain_run_id: string; response_text: string | null;
    step: { definition: { id: string }; run: { request_id: string; request: { requester_id: string | null } } } };
  const oldResult = await legacy.order("started_at", { ascending: false }).order("id")
    .range(offset, offset + LLM_RESPONSE_PAGE_SIZE - 1).overrideTypes<LegacyRow[], { merge: false }>();
  const page = pageResult("Unable to load LLM responses", oldResult, offset);
  return { ...page, registryReady: false, rows: page.rows.map((row): ResponseListEntry => ({
    id: row.id, started_at: row.started_at, llm_model_id: null, request_id: row.step.run.request_id,
    requester_id: row.step.run.request.requester_id, step_id: row.step.definition.id,
    response_excerpt: row.response_text, chain_run_id: row.chain_run_id,
  })) };
}

export async function getLlmResponse(admin: SupabaseClient, id: string) {
  const { data, error } = await admin.from("llm_responses").select(`
    ${attemptColumns},chain_run_id,
    step:prompt_chain_step_runs(execution_number,definition:prompt_chain_steps(position,name),run:prompt_chain_runs(request_id,mix_id,chain_id,request:generation_requests(requester_id))),
    ${failureColumns},system_prompt,user_prompt,request_config,actual_input,actual_output,
    provider_response_id,response_metadata,model_version:response_metadata->>modelVersion
  `).eq("id", id).maybeSingle().overrideTypes<Omit<ResponseDetail, "itineraryStyle">, { merge: false }>();
  if (error) return queryError("Unable to load LLM response", error);
  if (!data) return null;
  const { mix_id, chain_id } = data.step.run;
  return { ...data, itineraryStyle: await getRecordedItineraryStyle(admin, mix_id, chain_id) } satisfies ResponseDetail;
}

export async function getResponseRunStyleIds(admin: SupabaseClient, runIds: string[]) {
  const styleIds = new Map<string, string>();
  if (!runIds.length) return styleIds;
  const runs = await admin.from("prompt_chain_runs").select("id,mix_id,chain_id").in("id", [...new Set(runIds)]);
  if (runs.error) return queryError("Unable to load response chain runs", runs.error);
  if (!runs.data.length) return styleIds;
  const entries = await admin.from("itinerary_mix_entries").select("mix_id,chain_id,style_id")
    .in("mix_id", [...new Set(runs.data.map((run) => run.mix_id))])
    .in("chain_id", [...new Set(runs.data.map((run) => run.chain_id))]);
  if (entries.error) {
    if (["PGRST205", "42P01"].includes(entries.error.code)) return styleIds;
    return queryError("Unable to load response styles", entries.error);
  }
  const byMixAndChain = new Map<string, string | null>();
  for (const entry of entries.data) {
    const key = `${entry.mix_id}:${entry.chain_id}`;
    byMixAndChain.set(key, byMixAndChain.has(key) ? null : entry.style_id);
  }
  for (const run of runs.data) {
    const styleId = byMixAndChain.get(`${run.mix_id}:${run.chain_id}`);
    if (styleId) styleIds.set(run.id, styleId);
  }
  return styleIds;
}

async function getRecordedItineraryStyle(admin: SupabaseClient, mix_id: string, chain_id: string) {
  const association = await admin.from("itinerary_mix_entries")
    .select("style:itinerary_styles(name)").eq("mix_id", mix_id).eq("chain_id", chain_id)
    .maybeSingle().overrideTypes<{ style: { name: string } }, { merge: false }>();
  if (association.error && !["PGRST205", "42P01"].includes(association.error.code)) {
    return queryError("Unable to load the recorded itinerary style", association.error);
  }
  return association.data?.style?.name ?? null;
}

export async function getOutputSnapshot(admin: SupabaseClient, runId: string, outputId: string) {
  const { data, error } = await admin.from("generated_outputs")
    .select(`${outputColumns},rendered_guide,itinerary`)
    .eq("chain_run_id", runId).eq("id", outputId).maybeSingle()
    .overrideTypes<Output & { rendered_guide: string; itinerary: unknown }, { merge: false }>();
  if (error) return queryError("Unable to load generated itinerary", error);
  return data;
}

export async function getTraceProfiles(admin: SupabaseClient, ids: (string | null | undefined)[]) {
  const profileIds = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  if (!profileIds.length) return new Map<string, Profile>();
  const { data, error } = await admin.from("profiles").select("id,first_name,last_name")
    .in("id", profileIds).overrideTypes<Profile[], { merge: false }>();
  if (error || data === null) return queryError("Unable to load trace profiles", error);
  return new Map(data.map((profile) => [profile.id, profile]));
}

export async function getTraceVoteCount(admin: SupabaseClient, sidequestId: string | null | undefined) {
  if (!sidequestId) return null;
  const { count, error } = await admin.from("sidequest_votes").select("sidequest_id", { count: "exact", head: true })
    .eq("sidequest_id", sidequestId);
  if (error || count === null) return queryError("Unable to count SideQuest votes", error);
  return count;
}

export function recordedTemperature(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function itineraryHref(runId: string, output: Pick<Output, "id" | "sidequest_id">) {
  return output.sidequest_id ? `/sidequests/${output.sidequest_id}` : `/llm-prompt-chains/${runId}/itineraries/${output.id}`;
}

export function recordedPhotoUrl(photo: unknown) {
  if (!photo || typeof photo !== "object" || !("url" in photo) || typeof photo.url !== "string") return null;
  const url = URL.parse(photo.url);
  return url && ["http:", "https:"].includes(url.protocol) && !url.username && !url.password ? url.href : null;
}

export function redactRequestConfig(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactRequestConfig);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).map(([key, child]) => {
    const normalized = key.toLowerCase().replace(/[^a-z]/g, "");
    const sensitive = /(?:apikey|authorization|credential|password|secret|access(?:key|token)|refreshtoken|sessiontoken|bearertoken|cookie|headers)/.test(normalized);
    return [key, sensitive ? "[Redacted]" : redactRequestConfig(child)];
  }));
}

export function stepFormatLabel(format: string | null | undefined) {
  if (format === "text") return "Text";
  if (format === "json") return "JSON";
  return "—";
}

export function itineraryPreview(guide: string) {
  // The guide starts with its tagline, followed by separate timing and stop sections.
  const tagline = guide.trim().split(/\r?\n\s*\r?\n/, 1)[0];
  const words = tagline.split(/\s+/);
  return words.length > 6 ? `${words.slice(0, 6).join(" ")}...` : words.join(" ");
}

export function responsePreview(text: string | null) {
  if (!text?.trim()) return "—";
  const raw = text.trim();
  const openingFence = /^```(?:json)?[ \t]*\r?\n(?=\s*[{\[])/i;
  const excerpt = openingFence.test(raw) ? raw.replace(openingFence, "").replace(/\r?\n```$/, "") : raw;
  const compact = excerpt
    .replace(/\s*[\r\n]+\s*/g, " ").trim();
  return compact.length > 180 ? `${compact.slice(0, 180)}…` : compact;
}
