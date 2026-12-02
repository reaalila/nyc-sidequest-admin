import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

export const EXAMPLES = "/sidequest-examples";
export const EXAMPLES_PAGE_SIZE = 10;
type ExampleFields = {
  title: string; request_text: string; itinerary: string; quality_notes: string; style_id: string | null;
};
export type SidequestExample = ExampleFields & { id: string; display_id: number; created_at: string; style: { name: string } | null };
type Mutation = { operation: "create"; fields: ExampleFields } |
  { operation: "update"; id: string; fields: ExampleFields } | { operation: "delete"; id: string };
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export function parseExampleFilters(query: Record<string, unknown>) {
  return {
    q: typeof query.q === "string" ? query.q.trim().slice(0, 120) : "",
    style: typeof query.style === "string" && uuid.test(query.style) ? query.style : "",
    page: typeof query.page === "string" && /^\d{1,7}$/.test(query.page) ? Math.max(1, Number(query.page)) : 1,
  };
}

export function exampleListHref(filters: ReturnType<typeof parseExampleFilters>, page = filters.page, extra: Record<string, string> = {}) {
  const params = new URLSearchParams({
    ...(filters.q ? { q: filters.q } : {}), ...(filters.style ? { style: filters.style } : {}),
    ...(page > 1 ? { page: String(page) } : {}), ...extra,
  });
  return params.size ? `${EXAMPLES}?${params}` : EXAMPLES;
}

export async function listSidequestExamples(admin: SupabaseClient, { q, style, page }: ReturnType<typeof parseExampleFilters>) {
  const offset = (page - 1) * EXAMPLES_PAGE_SIZE;
  const query = admin.from("sidequest_examples")
    .select("id,title,request_text,itinerary,quality_notes,created_at,display_id,style_id,style:itinerary_styles(name)", { count: "exact" });
  if (style) query.eq("style_id", style);
  if (q) {
    const literal = JSON.stringify(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    query.or(`title.imatch.${literal},request_text.imatch.${literal},itinerary.imatch.${literal}`);
  }
  const { data, error, count } = await query.order("created_at", { ascending: false }).order("display_id", { ascending: false })
    .range(offset, offset + EXAMPLES_PAGE_SIZE - 1).overrideTypes<SidequestExample[], { merge: false }>();
  if (error?.code === "PGRST205" || error?.code === "42P01") return { pending: true, rows: [], count: 0, outOfRange: false };
  if (offset && (error?.code === "PGRST103" || (!error && count !== null && offset >= count))) {
    return { pending: false, rows: [], count: count ?? 0, outOfRange: true };
  }
  if (error || !data || count === null) throw new Error("Unable to load Sidequest Examples.");
  return { pending: false, rows: data, count, outOfRange: false };
}

function text(value: FormDataEntryValue | null, max: number) {
  return typeof value === "string" && value.trim().length <= max ? value.trim() : null;
}

function multiline(value: FormDataEntryValue | null, max: number) {
  return typeof value === "string" && value.trim() && value.length <= max ? value : null;
}

export function parseExampleMutation(form: FormData): Mutation | null {
  const operation = form.get("operation");
  const id = text(form.get("id"), 36);
  if (operation === "delete") return id && uuid.test(id) && form.get("confirm") === "yes" ? { operation, id } : null;
  if (operation !== "create" && (operation !== "update" || !id || !uuid.test(id))) return null;

  const title = text(form.get("title"), 160);
  const request_text = multiline(form.get("request"), 6000);
  const itinerary = multiline(form.get("itinerary"), 12000);
  const quality_notes = multiline(form.get("quality"), 4000);
  const style_id = text(form.get("style") ?? "", 36);
  if (!title || !request_text || !itinerary || !quality_notes || style_id === null || (style_id && !uuid.test(style_id))) return null;

  // Hidden legacy columns keep their database defaults on insert and are untouched on edit.
  const fields = { title, request_text, itinerary, quality_notes, style_id: style_id || null };
  if (operation === "create") return { operation, fields };
  return id ? { operation, id, fields } : null;
}

export async function mutateExample(admin: SupabaseClient, mutation: Mutation) {
  const examples = admin.from("sidequest_examples");
  const query = mutation.operation === "delete" ? examples.delete().eq("id", mutation.id)
    : mutation.operation === "update" ? examples.update(mutation.fields).eq("id", mutation.id) : examples.insert(mutation.fields);
  const { data, error } = await query.select("id").maybeSingle();
  if (error?.code === "23503") return "missing-style";
  if (error) return "failed";
  if (!data) return "missing";
  return mutation.operation === "delete" ? "deleted" : "saved";
}
