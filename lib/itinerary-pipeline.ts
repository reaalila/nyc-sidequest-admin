import "server-only";

import { MAX_ITINERARY_COUNT } from "./itinerary-mix-limits.mjs";
import type { SupabaseClient } from "@supabase/supabase-js";

export const STYLES = "/itinerary-styles";
export const MIX = "/itinerary-mix";
export const DRAFT_SLUG = "itinerary-admin-draft";
export const pipelineUuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
export type Style = { id: string; slug: string; name: string; description: string; chain_id: string };
export type Step = {
  id: string; position: number; name: string; kind: "llm" | "code"; provider_key: string | null;
  model_identifier: string | null; input_type: string; output_type: string;
  system_prompt_template: string | null; user_prompt_template: string | null; configured_temperature: number | null;
};
export type StyleDetail = Style & { chain: { version: number; steps: Step[] } };
export type MixEntry = {
  id: string; style_id: string; itinerary_count: number; created_at: string;
  style: Pick<Style, "name" | "slug" | "description">; chain: { version: number };
};

const styleColumns = "id,slug,name,description,chain_id";

export async function listPipelineStyles(admin: SupabaseClient, orderBy: "slug" | "created_at" = "slug") {
  const rows: Style[] = [];
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await admin.from("itinerary_styles").select(styleColumns).is("archived_at", null)
      .order(orderBy).order("id").range(offset, offset + 99).overrideTypes<Style[], { merge: false }>();
    if (error?.code === "PGRST205" || error?.code === "42P01") return null;
    if (error || !data) throw new Error("Unable to load itinerary styles.");
    rows.push(...data);
    if (data.length < 100) return rows;
  }
}

// Input is ordered by Postgres to retain sub-millisecond creation precision.
export function numberedStyles(styles: Style[]) {
  return styles.map((style, index) => ({ style, number: String(index + 1).padStart(2, "0") }));
}

export async function listReservedStyleSlugs(admin: SupabaseClient) {
  const slugs: string[] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await admin.from("itinerary_styles").select("slug")
      .order("slug").range(offset, offset + 499);
    if (error || !data) throw new Error("Unable to load reserved style slugs.");
    slugs.push(...data.map(({ slug }) => slug as string));
    if (data.length < 500) return slugs;
  }
}

export async function styleNameExists(admin: SupabaseClient, name: string, excludeId?: string) {
  const literal = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const query = admin.from("itinerary_styles").select("id")
    .filter("name", "imatch", `^[[:space:]]*${literal}[[:space:]]*$`);
  if (excludeId) query.neq("id", excludeId);
  const { data, error } = await query.limit(1);
  if (error || !data) throw new Error("Unable to check the style name.");
  return data.length > 0;
}

export async function getStoredStyleSlug(admin: SupabaseClient, id: string) {
  const { data, error } = await admin.from("itinerary_styles").select("slug")
    .eq("id", id).is("archived_at", null).maybeSingle();
  if (error) throw new Error("Unable to verify the stored style slug.");
  return data?.slug as string | undefined;
}

export async function getPipelineStyle(admin: SupabaseClient, id: string) {
  const { data, error } = await admin.from("itinerary_styles")
    .select(`${styleColumns},chain:prompt_chains(version,steps:prompt_chain_steps(id,position,name,kind,provider_key,model_identifier,input_type,output_type,system_prompt_template,user_prompt_template,configured_temperature))`)
    .eq("id", id).is("archived_at", null).maybeSingle().overrideTypes<StyleDetail, { merge: false }>();
  if (error?.code === "PGRST205" || error?.code === "42P01") return null;
  if (error) throw new Error("Unable to load itinerary style.");
  return data;
}

export async function getPipelineModels(admin: SupabaseClient, steps: Step[]) {
  const identifiers = [...new Set(steps.flatMap((step) => step.model_identifier ? [step.model_identifier] : []))];
  if (!identifiers.length) return new Map<string, string>();
  const { data, error } = await admin.from("llm_models").select("name,provider_model_id,provider:llm_providers(provider_key)")
    .in("provider_model_id", identifiers)
    .overrideTypes<{ name: string; provider_model_id: string; provider: { provider_key: string } }[], { merge: false }>();
  if (error || !data) throw new Error("Unable to load registered models.");
  return new Map(data.map((model) => [`${model.provider.provider_key}/${model.provider_model_id}`, model.name]));
}

export async function getActiveMixVersion(admin: SupabaseClient) {
  const { data: pointer, error } = await admin.from("active_prompt_chain_mix").select("mix_id,revision")
    .eq("singleton", true).maybeSingle()
    .overrideTypes<{ mix_id: string; revision: number }, { merge: false }>();
  if (error || !pointer || !Number.isSafeInteger(pointer.revision) || pointer.revision < 1) return null;
  const { data: mix, error: mixError } = await admin.from("prompt_chain_mixes").select("name,version")
    .eq("id", pointer.mix_id).maybeSingle()
    .overrideTypes<{ name: string; version: number }, { merge: false }>();
  return mixError || !mix ? null : { ...pointer, ...mix };
}

export async function getDraftMix(admin: SupabaseClient) {
  const { data: mix, error } = await admin.from("prompt_chain_mixes").select("id,version").eq("slug", DRAFT_SLUG)
    .order("version", { ascending: false }).limit(1).maybeSingle().overrideTypes<{ id: string; version: number }, { merge: false }>();
  if (error) throw new Error("Unable to load the draft mix.");
  if (!mix) return null;
  const entries: MixEntry[] = [];
  for (let offset = 0; ; offset += 100) {
    const { data, error: listError } = await admin.from("itinerary_mix_entries")
      .select("id,style_id,itinerary_count,created_at,style:itinerary_styles(name,slug,description),chain:prompt_chains(version)")
      .eq("mix_id", mix.id).order("created_at").order("id")
      .range(offset, offset + 99).overrideTypes<MixEntry[], { merge: false }>();
    if (listError || !data) throw new Error("Unable to load draft mix entries.");
    entries.push(...data);
    if (data.length < 100) return { ...mix, entries };
  }
}

function field(form: FormData, name: string, max: number) {
  const value = form.get(name);
  return typeof value === "string" && value.trim() && value.trim().length <= max ? value.trim() : null;
}

export function parseStyleMutation(form: FormData) {
  const operation = form.get("operation");
  const raw = form.get("target");
  const target = typeof raw === "string" && pipelineUuid.test(raw) ? raw : null;
  if (operation !== "create" && !target) return null;
  if (operation === "archive") return form.get("confirm") === "yes" ? { operation, target, payload: {} } : null;
  if (operation === "edit-step") {
    const step_id = field(form, "step", 36);
    const system = field(form, "system", 8000);
    const user = field(form, "user", 8000);
    return step_id && pipelineUuid.test(step_id) && system && user ? { operation, target, payload: { step_id, system, user } } : null;
  }
  if (operation !== "create" && operation !== "duplicate" && operation !== "update") return null;
  const slug = form.get("slug");
  const name = field(form, "name", 120);
  const description = field(form, "description", 800);
  if (!name || !description) return null;
  if (operation === "update") return { operation, target, payload: { name, description } };
  if (typeof slug !== "string" || slug.length > 80 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return null;
  if (operation !== "create") return { operation, target, payload: { slug, name, description } };
  const draft = field(form, "draft", 4000);
  const review = field(form, "review", 4000);
  return draft && review ? { operation, target: null, payload: { slug, name, description, draft, review } } : null;
}

type MixMutation = {
  operation: "add" | "update" | "remove";
  expected: string;
  target: string;
  requested_count: number | null;
  replacement?: string;
};

export function parseMixMutation(form: FormData): MixMutation | null {
  const operation = form.get("operation");
  const expected = field(form, "expected", 36);
  const target = field(form, "target", 36);
  if (!expected || !target || !pipelineUuid.test(expected) || !pipelineUuid.test(target)) return null;
  if (operation === "remove") return form.get("confirm") === "yes" ? { operation, expected, target, requested_count: null } : null;
  if (operation !== "add" && operation !== "update") return null;
  const count = form.get("count");
  if (typeof count !== "string" || !/^\d{1,2}$/.test(count) || Number(count) < 1 || Number(count) > MAX_ITINERARY_COUNT) return null;
  const replacement = form.get("style");
  if (replacement !== null && (operation !== "update" || typeof replacement !== "string" || !pipelineUuid.test(replacement))) return null;
  return { operation, expected, target, requested_count: Number(count), ...(replacement ? { replacement } : {}) };
}

export function pipelineMutationResult(error: { code?: string } | null) {
  switch (error?.code) {
    case undefined: return error ? "failed" : "saved";
    case "23505": return "duplicate";
    case "23503": return "in-use";
    case "P0002": case "40001": return "stale";
    case "23502": case "23514": case "22023": return "invalid";
    default: return "failed";
  }
}
