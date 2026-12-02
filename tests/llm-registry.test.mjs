import assert from "node:assert/strict";
import test from "node:test";
import { createClient } from "@supabase/supabase-js";
import { suggestProviderKey } from "../lib/provider-key.ts";
import { applyProtectedModelMutation, applyProviderMutation, applyRegistryMutation, isProviderInUse, listRegistry, parseRegistryMutation } from "../lib/llm-registry.ts";

const actor = "7d640a4e-16e9-477e-a61d-9be1d45f8bcb";
const provider = "359be957-2284-489a-b573-a764476e564d";
const form = (fields) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
};

test("provider creation attributes the authenticated actor and ignores unrecognized fields", () => {
  assert.deepEqual(parseRegistryMutation("providers", form({
    operation: "create", name: " Google ", providerKey: "google", created_by: provider, api_key: "ignored",
  }), actor), { operation: "create", fields: { name: "Google", provider_key: "google", created_by: actor } });
  assert.equal(parseRegistryMutation("providers", form({ operation: "create", name: "Google", providerKey: "Bad Key" }), actor), null);
});

test("model mutation validates provider and capability and supplies only the real editor", () => {
  const fields = { operation: "update", id: actor, name: "Gemini", providerId: provider,
    providerModelId: "gemini-3.5-flash-lite", temperature: "unknown", modified_by: provider };
  const result = parseRegistryMutation("models", form(fields), actor);
  assert.equal(result.fields.modified_by, actor);
  assert.equal(result.fields.supports_temperature, null);
  assert.equal(result.fields.provider_id, provider);
  assert.ok(Number.isFinite(Date.parse(result.fields.modified_at)));
  assert.equal(parseRegistryMutation("models", form({ ...fields, providerId: "missing" }), actor), null);
  assert.equal(parseRegistryMutation("models", form({ ...fields, temperature: "arbitrary" }), actor), null);
  assert.equal(parseRegistryMutation("models", form({ operation: "delete", id: "*" }), actor), null);
});

test("model creation and provider edits use server actor fields without changing creation history", () => {
  const created = parseRegistryMutation("models", form({ operation: "create", name: "Model",
    providerId: provider, providerModelId: "model", temperature: "yes", display_id: "999" }), actor);
  assert.equal(created.fields.created_by, actor);
  assert.equal("display_id" in created.fields, false);
  assert.equal("modified_by" in created.fields, false);
  const edited = parseRegistryMutation("providers", form({ operation: "update", id: provider,
    name: "Provider", created_by: provider, modified_by: provider }), actor);
  assert.equal(edited.fields.modified_by, actor);
  assert.ok(Number.isFinite(Date.parse(edited.fields.modified_at)));
  assert.equal("created_by" in edited.fields, false);
});

test("searches by stored display ID and keeps registry readable before the migration", async () => {
  const calls = [];
  const result = { id: actor, display_id: 1, provider: { display_id: 7 } };
  const admin = {
    from(table) {
      const call = { table };
      calls.push(call);
      return {
        select(columns) { call.columns = columns; return this; },
        eq(key, value) { call.filter = [key, value]; return this; },
        regexIMatch(key, value) { call.filter = [key, value]; return this; },
        order() { return this; },
        range(start, end) { call.range = [start, end]; return this; },
        overrideTypes() {
          if (calls.length === 2) return { error: { code: "42703" } };
          return { data: calls.length === 1 ? [result] : [{ id: actor }], error: null, count: 21 };
        },
      };
    },
  };
  assert.deepEqual((await listRegistry(admin, "models", 2, "1")).rows, [result]);
  assert.deepEqual(calls[0].filter, ["display_id", 1]);
  assert.match(calls[0].columns, /provider:llm_providers\(display_id\)/);
  assert.deepEqual(calls[0].range, [20, 39]);
  assert.equal((await listRegistry(admin, "providers", 1, "Google")).rows[0].id, actor);
  assert.doesNotMatch(calls[2].columns, /display_id/);
});

test("suggests a lowercase internal key accepted by provider creation validation", () => {
  for (const [name, key] of [["  Google Cloud  ", "google-cloud"], ["123 Éxample / AI", "example-ai"]]) {
    assert.equal(suggestProviderKey(name), key);
    assert.equal(parseRegistryMutation("providers", form({ operation: "create", name, providerKey: key }), actor).fields.provider_key, key);
  }
  assert.equal(suggestProviderKey("123 !"), "");
  assert.ok(suggestProviderKey("A".repeat(100)).length <= 64);
});

test("registry mutations send audited fields and UUID filters and respect database rejections", async () => {
  const calls = [];
  const results = [[200, { id: provider }], [200, { id: provider }],
    [409, { code: "23503", message: "Registry entry is referenced by a recorded response" }],
    [409, { code: "23503", message: "Referenced by a model" }],
    [200, null], [200, { id: provider }]];
  const admin = createClient("https://registry.invalid", "fixture", { auth: { persistSession: false }, global: {
    fetch(input, init) {
      calls.push({ url: new URL(input), method: init.method, data: init.body ? JSON.parse(init.body) : null });
      const [status, response] = results.shift();
      return Promise.resolve(Response.json(response, { status }));
    },
  } });
  const create = parseRegistryMutation("providers", form({ operation: "create", name: "Example", providerKey: "example" }), actor);
  const edit = parseRegistryMutation("models", form({ operation: "update", id: provider, name: "Example",
    providerId: actor, providerModelId: "example-model", temperature: "unknown" }), actor);
  const remove = parseRegistryMutation("providers", form({ operation: "delete", id: provider }), actor);
  assert.equal(await applyRegistryMutation(admin, "providers", create), "saved");
  assert.equal(await applyRegistryMutation(admin, "models", edit), "saved");
  assert.equal(await applyRegistryMutation(admin, "models", edit), "in-use");
  assert.equal(await applyRegistryMutation(admin, "providers", remove), "in-use");
  assert.equal(await applyRegistryMutation(admin, "providers", remove), "missing");
  assert.equal(await applyRegistryMutation(admin, "providers", remove), "deleted");
  assert.deepEqual(calls.map(({ method }) => method), ["POST", "PATCH", "PATCH", "DELETE", "DELETE", "DELETE"]);
  assert.equal(calls[0].data.created_by, actor);
  assert.equal(calls[1].data.modified_by, actor);
  assert.ok(Number.isFinite(Date.parse(calls[1].data.modified_at)));
  assert.equal("created_by" in calls[1].data || "created_at" in calls[1].data || "display_id" in calls[1].data, false);
  assert.equal(calls[1].data.provider_id, actor);
  assert.equal(calls[1].url.pathname, "/rest/v1/llm_models");
  assert.ok(calls.slice(1).every(({ url }) => url.searchParams.get("id") === `eq.${provider}`));
});

test("enforces model usage restrictions before sending privileged mutations", async () => {
  const model = {
    id: actor, provider_id: provider, provider_model_id: "example-model",
    supports_temperature: true, provider: { provider_key: "example" },
  };
  const edit = (changes = {}) => parseRegistryMutation("models", form({
    operation: "update", id: model.id, name: "Renamed", providerId: provider,
    providerModelId: model.provider_model_id, temperature: "yes", ...changes,
  }), actor);
  const remove = { operation: "delete", id: model.id };

  for (const [steps, responses, mutation, expected, write] of [
    [[{ configured_temperature: 0 }], [], edit(), "saved", "PATCH"],
    [[{ configured_temperature: 0 }], [], edit({ temperature: "no" }), "temperature-in-use"],
    [[{ configured_temperature: null }], [], edit({ temperature: "no" }), "saved", "PATCH"],
    [[], [{ id: actor }], edit({ providerId: actor }), "in-use"],
    [[{ configured_temperature: null }], [], edit({ providerModelId: "different" }), "in-use"],
    [[], [{ id: actor }], remove, "in-use"],
    [[], [], edit({ providerId: actor, providerModelId: "different", temperature: "no" }), "saved", "PATCH"],
    [[], [], remove, "deleted", "DELETE"],
    [null, [], remove, "usage-unavailable"],
  ]) {
    const writes = [];
    const admin = createClient("https://registry.invalid", "fixture", {
      auth: { persistSession: false },
      global: { fetch(input, init) {
        const url = new URL(input);
        if (init.method !== "GET") {
          writes.push(init.method);
          assert.equal(url.searchParams.get("id"), `eq.${model.id}`);
          return Promise.resolve(Response.json({ id: model.id }));
        }
        if (url.pathname.endsWith("/prompt_chain_steps")) {
          assert.equal(url.searchParams.get("model_identifier"), "eq.example-model");
          return Promise.resolve(steps ? Response.json(steps) : Response.json({ code: "42501" }, { status: 403 }));
        }
        if (url.pathname.endsWith("/llm_responses")) {
          assert.match(url.searchParams.get("or"), /llm_model_id\.eq\./);
          return Promise.resolve(Response.json(responses));
        }
        return Promise.resolve(Response.json(model));
      } },
    });
    assert.equal(await applyProtectedModelMutation(admin, mutation), expected);
    assert.deepEqual(writes, write ? [write] : []);
  }
});

test("checks provider usage across registered models, chain steps, and recorded responses", async () => {
  for (const referencedBy of [null, "llm_models", "prompt_chain_steps", "llm_responses", "error"]) {
    const admin = createClient("https://registry.invalid", "fixture", {
      auth: { persistSession: false },
      global: { fetch(input) {
        const url = new URL(input);
        const table = url.pathname.split("/").at(-1);
        assert.equal(url.searchParams.get("limit"), "1");
        if (table === "llm_models") assert.equal(url.searchParams.get("provider_id"), `eq.${provider}`);
        else assert.equal(url.searchParams.get("provider_key"), "eq.example");
        if (referencedBy === "error") return Promise.resolve(Response.json({ code: "42501" }, { status: 403 }));
        return Promise.resolve(Response.json(table === referencedBy ? [{ id: actor }] : []));
      } },
    });
    const usage = isProviderInUse(admin, { id: provider, provider_key: "example" });
    if (referencedBy === "error") await assert.rejects(usage, /Unable to verify provider usage/);
    else assert.equal(await usage, Boolean(referencedBy));
  }
});

test("validates provider key edits and routes actual key changes through the protected RPC", async () => {
  const edit = (key) => parseRegistryMutation("providers", form({
    operation: "update", id: provider, name: "Provider", providerKey: key,
  }), actor);
  for (const key of ["", "Invalid", "has spaces", " leading", "a".repeat(65)]) {
    assert.equal(edit(key), null);
  }

  for (const [key, code, expected] of [
    ["new_key", null, "saved"],
    ["taken", "23505", "duplicate"],
    ["referenced", "23503", "provider-key-in-use"],
    ["uninstalled", "PGRST202", "provider-key-unavailable"],
    ["original", null, "saved"],
  ]) {
    const writes = [];
    const admin = createClient("https://registry.invalid", "fixture", {
      auth: { persistSession: false },
      global: { fetch(input, init) {
        if (init.method === "GET") return Promise.resolve(Response.json({ provider_key: "original" }));
        writes.push({ url: new URL(input), method: init.method, body: JSON.parse(init.body) });
        if (code) return Promise.resolve(Response.json({ code }, { status: 409 }));
        return Promise.resolve(Response.json(init.method === "PATCH" ? { id: provider } : provider));
      } },
    });
    assert.equal(await applyProviderMutation(admin, edit(key)), expected);
    assert.equal(writes.length, 1);
    if (key === "original") {
      assert.equal(writes[0].method, "PATCH");
      assert.equal(writes[0].url.searchParams.get("id"), `eq.${provider}`);
      assert.equal("provider_key" in writes[0].body, false);
    } else {
      assert.match(writes[0].url.pathname, /\/rpc\/update_unused_llm_provider_key$/);
      assert.deepEqual(writes[0].body, { p_id: provider, p_name: "Provider", p_provider_key: key, p_actor: actor });
    }
  }
});
