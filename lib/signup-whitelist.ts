import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

export const whitelist = {
  domains: { table: "allowed_signup_domains", column: "domain", path: "/whitelist/domains" },
  addresses: { table: "whitelisted_email_addresses", column: "email", path: "/whitelist/email-addresses" },
} as const;
export type WhitelistKind = keyof typeof whitelist;
type Entry = { id: string; value: string };
type Mutation =
  | { operation: "create"; value: string }
  | { operation: "update"; id: string; value: string }
  | { operation: "delete"; id: string };

export const whitelistPageSize = 20;
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const label = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const localPart = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/;

function validDomain(domain: string) {
  const labels = domain.split(".");
  return domain.length <= 253 && labels.length >= 2 && /[a-z]/.test(labels[labels.length - 1]) && labels.every((part) => label.test(part));
}

export function normalizeWhitelistValue(kind: WhitelistKind, input: FormDataEntryValue | null) {
  if (typeof input !== "string") return null;
  const value = input.trim().toLowerCase();
  if (kind === "domains") return validDomain(value) ? value : null;
  const [local, domain, extra] = value.split("@");
  return value.length <= 254 && local.length <= 64 && localPart.test(local) &&
    domain && extra === undefined && validDomain(domain) ? value : null;
}

export function parseWhitelistMutation(kind: WhitelistKind, form: FormData): Mutation | null {
  const operation = form.get("operation");
  const rawId = form.get("id");
  const id = typeof rawId === "string" && uuid.test(rawId) ? rawId : null;
  if (operation === "delete") return id && form.get("confirm") === "yes" ? { operation, id } : null;
  if (operation !== "create" && (operation !== "update" || !id)) return null;
  const value = normalizeWhitelistValue(kind, form.get("value"));
  if (!value) return null;
  if (operation === "create") return { operation, value };
  return id ? { operation, id, value } : null;
}

export async function listWhitelist(admin: SupabaseClient, kind: WhitelistKind, page: number) {
  const { table, column } = whitelist[kind];
  const offset = (page - 1) * whitelistPageSize;
  const read = (newestFirst: boolean) => {
    const query = admin.from(table).select(`id,value:${column}`, { count: "exact" });
    if (newestFirst) query.order("created_at", { ascending: false, nullsFirst: false });
    return query.order(column).order("id").range(offset, offset + whitelistPageSize - 1)
      .overrideTypes<Entry[], { merge: false }>();
  };
  const first = await read(true);
  const { data, count, error } = first.error?.code === "42703" || first.error?.code === "PGRST204"
    ? await read(false)
    : first;
  if (error?.code === "PGRST205" || error?.code === "42P01") return { pending: true, rows: [], count: 0, outOfRange: false };
  if (offset && (error?.code === "PGRST103" || (!error && count !== null && offset >= count))) {
    return { pending: false, rows: [], count: count ?? 0, outOfRange: true };
  }
  if (error || !data || count === null) throw new Error("Unable to load whitelist entries.");
  return { pending: false, rows: data, count, outOfRange: false };
}

export async function listAllWhitelistEntries(admin: SupabaseClient, kind: WhitelistKind) {
  const first = await listWhitelist(admin, kind, 1);
  const rows = [...first.rows];
  for (let page = 2; (page - 1) * whitelistPageSize < first.count; page++) {
    const next = await listWhitelist(admin, kind, page);
    if (next.pending || next.outOfRange) break;
    rows.push(...next.rows);
  }
  return { ...first, rows };
}

export async function mutateWhitelist(admin: SupabaseClient, kind: WhitelistKind, mutation: Mutation) {
  const { table } = whitelist[kind];
  const list = admin.from(table);
  let query;
  if (mutation.operation === "delete") {
    query = list.delete().eq("id", mutation.id);
  } else {
    const fields: { domain?: string; email?: string } = kind === "domains" ? { domain: mutation.value } : { email: mutation.value };
    query = mutation.operation === "update" ? list.update(fields).eq("id", mutation.id) : list.insert(fields);
  }
  const { data, error } = await query.select("id").maybeSingle();
  if (error?.code === "23505") return "duplicate";
  if (error?.code === "23514") return "invalid";
  if (error) return "failed";
  if (!data) return "missing";
  return mutation.operation === "delete" ? "deleted" : "saved";
}
