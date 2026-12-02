import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

export type RegistryKind = "providers" | "models";
type Audit = { id: string; display_id?: number; name: string; created_at: string; created_by: string | null; modified_at: string | null; modified_by: string | null };
export type Provider = Audit & { provider_key: string };
export type Model = Audit & { provider_id: string; provider_model_id: string; supports_temperature: boolean | null; provider?: { display_id: number } | null };

const auditColumns = "id,name,created_at,created_by,modified_at,modified_by";
export const providerColumns = `${auditColumns},provider_key`;
export const registryPageSize = 20;
export const registryUuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const providerKey = /^[a-z][a-z0-9_-]{0,63}$/;
const modelKey = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,199}$/;

export function registryMissing(error: { code?: string } | null) {
  return error?.code === "42P01" || error?.code === "PGRST205";
}

export async function listRegistry(admin: SupabaseClient, kind: RegistryKind, page: number, search: string) {
  const offset = (page - 1) * registryPageSize;
  const columns = kind === "providers" ? providerColumns : `${auditColumns},provider_id,provider_model_id,supports_temperature`;
  const displayId = /^[1-9]\d{0,9}$/.test(search) && Number(search) <= 2147483647 ? Number(search) : null;
  const read = (withDisplayId: boolean) => {
    const providerDisplay = kind === "models" ? ",provider:llm_providers(display_id)" : "";
    const query = admin.from(`llm_${kind}`)
      .select(withDisplayId ? `${columns},display_id${providerDisplay}` : columns, { count: "exact" });
    if (registryUuid.test(search)) query.eq("id", search);
    else if (withDisplayId && displayId !== null) query.eq("display_id", displayId);
    else if (search) query.regexIMatch("name", search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    return query.order("created_at", { ascending: false }).order("id")
      .range(offset, offset + registryPageSize - 1).overrideTypes<(Provider | Model)[], { merge: false }>();
  };
  const first = await read(true);
  const { data, error, count } = first.error?.code === "42703" || first.error?.code === "PGRST204"
    ? await read(false) : first;
  if (registryMissing(error)) return { pending: true, rows: [], count: 0, outOfRange: false };
  if (offset > 0 && (error?.code === "PGRST103" || (!error && count !== null && offset >= count))) {
    return { pending: false, rows: [], count: count ?? 0, outOfRange: true };
  }
  if (error || !data || count === null) throw new Error("Unable to load LLM registry.");
  return { pending: false, rows: data, count, outOfRange: false };
}

type MutationFields = Record<string, string | boolean | null>;
type RegistryMutation =
  | { operation: "create"; fields: MutationFields }
  | { operation: "update"; id: string; fields: MutationFields }
  | { operation: "delete"; id: string };

export function parseRegistryMutation(kind: RegistryKind, form: FormData, actor: string): RegistryMutation | null {
  const operation = form.get("operation");
  const id = form.get("id");
  if (operation !== "create" && operation !== "update" && operation !== "delete") return null;
  if (operation !== "create" && (typeof id !== "string" || !registryUuid.test(id))) return null;
  if (operation === "delete") return { operation, id: id as string };

  const name = form.get("name");
  if (typeof name !== "string" || !name.trim() || name.trim().length > 120) return null;
  const fields: Record<string, string | boolean | null> = { name: name.trim() };
  if (kind === "models") {
    const capability = form.get("temperature");
    if (capability !== "yes" && capability !== "no" && capability !== "unknown") return null;
    fields.supports_temperature = capability === "unknown" ? null : capability === "yes";
  }
  if (kind === "providers" && (operation === "create" || form.has("providerKey"))) {
    const key = form.get("providerKey");
    if (typeof key !== "string" || !providerKey.test(key)) return null;
    fields.provider_key = key;
  } else if (kind === "models") {
    const provider = form.get("providerId");
    const identifier = form.get("providerModelId");
    if (typeof provider !== "string" || !registryUuid.test(provider) ||
        typeof identifier !== "string" || !modelKey.test(identifier)) return null;
    fields.provider_id = provider;
    fields.provider_model_id = identifier;
  }
  if (operation === "update") {
    return { operation, id: id as string, fields: { ...fields, modified_by: actor, modified_at: new Date().toISOString() } };
  }
  return { operation, fields: { ...fields, created_by: actor } };
}

export async function applyRegistryMutation(admin: SupabaseClient, kind: RegistryKind, mutation: RegistryMutation) {
  const table = admin.from(`llm_${kind}`);
  const query = mutation.operation === "create" ? table.insert(mutation.fields)
    : mutation.operation === "update" ? table.update(mutation.fields).eq("id", mutation.id)
    : table.delete().eq("id", mutation.id);
  const { data, error } = await query.select("id").maybeSingle();
  if (registryMissing(error)) return "pending";
  if (error?.code === "23505") return "duplicate";
  if (error?.code === "23503") {
    return mutation.operation === "delete" || error.message.startsWith("Registry entry is referenced") ? "in-use" : "reference";
  }
  if (error) return "failed";
  if (!data) return "missing";
  return mutation.operation === "delete" ? "deleted" : "saved";
}

export async function getModelUsage(admin: SupabaseClient, model: Pick<Model, "id" | "provider_model_id">, providerKey: string) {
  const [steps, responses] = await Promise.all([
    admin.from("prompt_chain_steps").select("configured_temperature")
      .eq("provider_key", providerKey).eq("model_identifier", model.provider_model_id)
      .order("configured_temperature", { ascending: false, nullsFirst: false }).limit(1),
    admin.from("llm_responses").select("id")
      .or(`llm_model_id.eq.${model.id},and(provider_key.eq.${providerKey},model_identifier.eq."${model.provider_model_id}")`)
      .limit(1),
  ]);
  if (steps.error || responses.error || !steps.data || !responses.data) {
    throw new Error("Unable to verify model usage.");
  }
  return {
    inUse: steps.data.length > 0 || responses.data.length > 0,
    temperatureLocked: steps.data[0]?.configured_temperature != null,
  };
}

export async function applyProtectedModelMutation(admin: SupabaseClient, mutation: RegistryMutation) {
  if (mutation.operation === "create") return applyRegistryMutation(admin, "models", mutation);
  const { data, error } = await admin.from("llm_models")
    .select("id,provider_id,provider_model_id,supports_temperature,provider:llm_providers(provider_key)")
    .eq("id", mutation.id).maybeSingle()
    .overrideTypes<Pick<Model, "id" | "provider_id" | "provider_model_id" | "supports_temperature"> &
      { provider: { provider_key: string } }, { merge: false }>();
  if (registryMissing(error)) return "pending";
  if (error) return "failed";
  if (!data) return "missing";

  let usage;
  try {
    usage = await getModelUsage(admin, data, data.provider.provider_key);
  } catch {
    return "usage-unavailable";
  }
  if (mutation.operation === "delete") {
    return usage.inUse ? "in-use" : applyRegistryMutation(admin, "models", mutation);
  }
  if (usage.inUse && (mutation.fields.provider_id !== data.provider_id ||
    mutation.fields.provider_model_id !== data.provider_model_id)) return "in-use";
  if (usage.temperatureLocked && mutation.fields.supports_temperature !== data.supports_temperature) {
    return "temperature-in-use";
  }
  return applyRegistryMutation(admin, "models", mutation);
}

export async function isProviderInUse(admin: SupabaseClient, provider: Pick<Provider, "id" | "provider_key">) {
  const [models, steps, responses] = await Promise.all([
    admin.from("llm_models").select("id").eq("provider_id", provider.id).limit(1),
    admin.from("prompt_chain_steps").select("id").eq("provider_key", provider.provider_key).limit(1),
    admin.from("llm_responses").select("id").eq("provider_key", provider.provider_key).limit(1),
  ]);
  if (models.error || steps.error || responses.error || !models.data || !steps.data || !responses.data) {
    throw new Error("Unable to verify provider usage.");
  }
  return models.data.length > 0 || steps.data.length > 0 || responses.data.length > 0;
}

export async function applyProviderMutation(admin: SupabaseClient, mutation: RegistryMutation) {
  if (mutation.operation !== "update" || typeof mutation.fields.provider_key !== "string") {
    return applyRegistryMutation(admin, "providers", mutation);
  }

  const { provider_key, ...fields } = mutation.fields;
  const { data: current, error: lookupError } = await admin.from("llm_providers")
    .select("provider_key").eq("id", mutation.id).maybeSingle();
  if (lookupError) return registryMissing(lookupError) ? "pending" : "failed";
  if (!current) return "missing";
  if (current.provider_key === provider_key) {
    return applyRegistryMutation(admin, "providers", { ...mutation, fields });
  }

  const { data, error } = await admin.rpc("update_unused_llm_provider_key", {
    p_id: mutation.id, p_name: fields.name, p_provider_key: provider_key, p_actor: fields.modified_by,
  });
  if (error?.code === "PGRST202" || error?.code === "42883") return "provider-key-unavailable";
  if (error?.code === "23505") return "duplicate";
  if (error?.code === "23503") return "provider-key-in-use";
  if (error?.code === "22023") return "invalid";
  if (error) return "failed";
  return data ? "saved" : "missing";
}
