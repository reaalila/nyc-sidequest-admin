import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

export type DictionaryKind = "terms" | "term_types";
export type TermType = { id: string; name: string; created_at: string; updated_at: string | null };
type TermTypeWithCount = TermType & { terms: [{ count: number }] };
export type Term = TermType & {
  term_type_id: string; definition: string; example_sentence: string; type: { name: string };
};

export const dictionaryPageSize = { terms: 10, term_types: 20 } as const;
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const common = "id,name,created_at,updated_at";

export function dictionaryPath(kind: DictionaryKind) {
  return kind === "terms" ? "/terms" : "/term-types";
}

export async function listDictionary(admin: SupabaseClient, kind: DictionaryKind, search: string, page: number) {
  const pageSize = dictionaryPageSize[kind];
  const offset = (page - 1) * pageSize;
  const columns = kind === "terms" ? `${common},term_type_id,definition,example_sentence,type:term_types(name)` : `${common},terms(count)`;
  const query = admin.from(kind).select(columns, { count: "exact" });
  if (search) {
    const pattern = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (kind === "terms") {
      const literal = JSON.stringify(pattern);
      query.or(`name.imatch.${literal},definition.imatch.${literal},example_sentence.imatch.${literal}`);
    } else query.regexIMatch("name", pattern);
  }
  const { data, count, error } = await query.order("created_at", { ascending: false }).order("id")
    .range(offset, offset + pageSize - 1).overrideTypes<(Term | TermTypeWithCount)[], { merge: false }>();
  if (error?.code === "42P01" || error?.code === "PGRST205") return { pending: true, rows: [], count: 0, outOfRange: false };
  if (offset && (error?.code === "PGRST103" || (!error && count !== null && offset >= count))) {
    return { pending: false, rows: [], count: count ?? 0, outOfRange: true };
  }
  if (error || !data || count === null) throw new Error("Unable to load the dictionary.");
  return { pending: false, rows: data, count, outOfRange: false };
}

export async function listTypeOptions(admin: SupabaseClient) {
  const { data, error } = await admin.from("term_types").select("id,name").order("name").order("id")
    .overrideTypes<Pick<TermType, "id" | "name">[], { merge: false }>();
  if (error || !data) throw new Error("Unable to load term types.");
  return data;
}

type Fields = { name: string } | { name: string; term_type_id: string; definition: string; example_sentence: string };
type Mutation =
  | { operation: "create"; fields: Fields }
  | { operation: "update"; id: string; fields: Fields }
  | { operation: "delete"; id: string };

function text(form: FormData, key: string, max: number) {
  const value = form.get(key);
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed && Array.from(trimmed).length <= max ? trimmed : null;
}

export function parseDictionaryMutation(kind: DictionaryKind, form: FormData): Mutation | null {
  const operation = form.get("operation");
  const submittedId = form.get("id");
  const id = typeof submittedId === "string" && uuid.test(submittedId) ? submittedId : null;
  if (operation === "delete") return id ? { operation, id } : null;
  if (operation !== "create" && (operation !== "update" || !id)) return null;

  const name = text(form, "name", kind === "terms" ? 120 : 80);
  if (!name) return null;
  let fields: Fields = { name };
  if (kind === "terms") {
    const typeId = form.get("termTypeId");
    const definition = text(form, "definition", 2000);
    const example = text(form, "exampleSentence", 1000);
    if (typeof typeId !== "string" || !uuid.test(typeId) || !definition || !example) return null;
    fields = { name, term_type_id: typeId, definition, example_sentence: example };
  }
  if (operation === "create") return { operation, fields };
  return id ? { operation, id, fields } : null;
}

export async function mutateDictionary(admin: SupabaseClient, kind: DictionaryKind, mutation: Mutation) {
  const table = admin.from(kind);
  const query = mutation.operation === "create" ? table.insert(mutation.fields)
    : mutation.operation === "update" ? table.update(mutation.fields).eq("id", mutation.id)
    : table.delete().eq("id", mutation.id);
  const { data, error } = await query.select("id").maybeSingle();
  if (mutation.operation === "delete" && (error?.code === "23001" || error?.code === "23503")) return "in-use";
  if (error?.code === "23503") return "missing-type";
  if (error?.code === "23505") return "duplicate";
  if (error) return "failed";
  if (!data) return "missing";
  return mutation.operation === "delete" ? "deleted" : "saved";
}
