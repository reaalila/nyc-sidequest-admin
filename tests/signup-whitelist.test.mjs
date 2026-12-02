import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { createClient } from "@supabase/supabase-js";
import { listAllWhitelistEntries, listWhitelist, mutateWhitelist, normalizeWhitelistValue, parseWhitelistMutation } from "../lib/signup-whitelist.ts";

const id = "359be957-2284-489a-b573-a764476e564d";
function form(fields) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

test("normalizes case, preserves exact e-mail aliases, and rejects invalid entries", () => {
  assert.equal(normalizeWhitelistValue("domains", " NYC.Example.COM "), "nyc.example.com");
  assert.equal(normalizeWhitelistValue("addresses", " Person+Tag@EXAMPLE.COM "), "person+tag@example.com");
  for (const invalid of ["example", "*.example.com", "https://example.com", "example.com/path", "a.-example.com", "127.0.0.1", `${"a".repeat(64)}.com`]) {
    assert.equal(normalizeWhitelistValue("domains", invalid), null);
  }
  for (const invalid of ["a..b@example.com", ".a@example.com", "a@b", "a@@example.com", "a b@example.com", `${"a".repeat(65)}@example.com`]) {
    assert.equal(normalizeWhitelistValue("addresses", invalid), null);
  }
});

test("requires an entry UUID and explicit confirmation for deletion", () => {
  assert.equal(parseWhitelistMutation("domains", form({ operation: "delete", id })), null);
  assert.equal(parseWhitelistMutation("domains", form({ operation: "delete", id: "*", confirm: "yes" })), null);
  assert.deepEqual(parseWhitelistMutation("domains", form({ operation: "delete", id, confirm: "yes" })), { operation: "delete", id });
});

test("writes canonical values, handles duplicate races, and scopes edit/delete by UUID", async () => {
  const responses = [[200, { id }], [409, { code: "23505" }], [200, { id }], [200, { id }]];
  const calls = [];
  const admin = createClient("https://whitelist.invalid", "fixture", { auth: { persistSession: false }, global: {
    fetch(input, init) {
      calls.push({ url: new URL(input), method: init.method, body: init.body && JSON.parse(init.body) });
      const [status, payload] = responses.shift();
      return Promise.resolve(Response.json(payload, { status }));
    },
  } });
  for (const [value, expected] of [[" Example.COM ", "saved"], ["example.com", "duplicate"]]) {
    assert.equal(await mutateWhitelist(admin, "domains", parseWhitelistMutation("domains", form({ operation: "create", value }))), expected);
  }
  assert.deepEqual(calls[0].body, calls[1].body);
  assert.deepEqual(calls[0].body, { domain: "example.com" });
  for (const [operation, expected] of [["update", "saved"], ["delete", "deleted"]]) {
    assert.equal(await mutateWhitelist(admin, "addresses", parseWhitelistMutation("addresses",
      form({ operation, id, value: " PERSON@example.com ", confirm: "yes" }))), expected);
  }
  assert.deepEqual(calls.map(({ method }) => method), ["POST", "POST", "PATCH", "DELETE"]);
  assert.ok(calls.slice(2).every(({ url }) => url.pathname.endsWith("/whitelisted_email_addresses") && url.searchParams.get("id") === `eq.${id}`));
  assert.deepEqual(calls[2].body, { email: "person@example.com" });
});

test("both server actions check existing superadmin authorization before using the table client", async () => {
  const stubs = {
    "@/lib/admin-access": "export const getSuperAdminApiAccess=()=>globalThis.whitelistAccess;",
    "next/cache": "export const revalidatePath=()=>{};",
    "next/navigation": "export const redirect=(url)=>{throw new Error(url);};",
  };
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (stubs[specifier]) return { url: "data:text/javascript," + encodeURIComponent(stubs[specifier]), shortCircuit: true };
      return next(specifier === "@/lib/signup-whitelist" ? new URL("../lib/signup-whitelist.ts", import.meta.url).href : specifier, context);
    },
  });
  let actions;
  try {
    actions = await import("../app/(admin)/whitelist/whitelist-actions.ts");
  } finally {
    hooks.deregister();
  }
  try {
    for (const [action, value] of [[actions.saveDomain, "example.com"], [actions.saveEmailAddress, "a@example.com"]]) {
      for (const [status, path] of [[401, "/login"], [403, "/login?error=unauthorized"]]) {
        globalThis.whitelistAccess = { authorized: false, response: { status },
          get admin() { assert.fail("Unauthorized action accessed the database client"); } };
        await assert.rejects(action(form({ operation: "create", value })), { message: path });
      }
    }
  } finally {
    delete globalThis.whitelistAccess;
  }
});

test("lists every domain even when the Domains page has no pagination controls", async () => {
  const rows = Array.from({ length: 21 }, (_, index) => ({ id: String(index), value: `domain${index}.example` }));
  const offsets = [];
  const admin = createClient("https://whitelist.invalid", "fixture", { auth: { persistSession: false }, global: {
    fetch(input) {
      const url = new URL(input);
      assert.equal(url.pathname, "/rest/v1/allowed_signup_domains");
      assert.equal(url.searchParams.get("order"), "created_at.desc.nullslast,domain.asc,id.asc");
      const offset = Number(url.searchParams.get("offset"));
      offsets.push(offset);
      const page = rows.slice(offset, offset + 20);
      return Promise.resolve(Response.json(page, {
        headers: { "content-range": `${offset}-${offset + page.length - 1}/${rows.length}` },
      }));
    },
  } });
  assert.deepEqual((await listAllWhitelistEntries(admin, "domains")).rows, rows);
  assert.deepEqual(offsets, [0, 20]);
});

test("falls back to the existing domain ordering before the timestamp migration", async () => {
  const orders = [];
  const row = { id, value: "example.edu" };
  const admin = createClient("https://whitelist.invalid", "fixture", { auth: { persistSession: false }, global: {
    fetch(input) {
      orders.push(new URL(input).searchParams.get("order"));
      return Promise.resolve(orders.length === 1
        ? Response.json({ code: "42703" }, { status: 400 })
        : Response.json([row], { headers: { "content-range": "0-0/1" } }));
    },
  } });
  assert.deepEqual((await listWhitelist(admin, "domains", 1)).rows, [row]);
  assert.deepEqual(orders, ["created_at.desc.nullslast,domain.asc,id.asc", "domain.asc,id.asc"]);
});

test("reads every whitelisted email in timestamp order across database batches", async () => {
  const rows = Array.from({ length: 21 }, (_, index) => ({ id: String(index), value: `user${index}@example.edu` }));
  const offsets = [];
  const admin = createClient("https://whitelist.invalid", "fixture", { auth: { persistSession: false }, global: {
    fetch(input) {
      const url = new URL(input);
      assert.equal(url.pathname, "/rest/v1/whitelisted_email_addresses");
      assert.equal(url.searchParams.get("order"), "created_at.desc.nullslast,email.asc,id.asc");
      const offset = Number(url.searchParams.get("offset"));
      offsets.push(offset);
      const page = rows.slice(offset, offset + 20);
      return Promise.resolve(Response.json(page, {
        headers: { "content-range": `${offset}-${offset + page.length - 1}/${rows.length}` },
      }));
    },
  } });
  assert.deepEqual((await listAllWhitelistEntries(admin, "addresses")).rows, rows);
  assert.deepEqual(offsets, [0, 20]);
});
