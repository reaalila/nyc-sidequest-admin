import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { createClient } from "@supabase/supabase-js";
import { exampleListHref, listSidequestExamples, mutateExample, parseExampleFilters, parseExampleMutation } from "../lib/sidequest-examples.ts";

const id = "359be957-2284-489a-b573-a764476e564d";
function form(fields) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.append(key, value);
  return data;
}
const fields = { title: "Example route", request: "A short walk", itinerary: "An outdoor outing\n\n1. Park",
  quality: "Fits the request", style: id };

test("validates the five example fields and permits an unassigned style", () => {
  const mutation = parseExampleMutation(form({ operation: "create", ...fields, budget: "0", stopPlace: "Legacy" }));
  assert.deepEqual(mutation.fields, {
    title: fields.title, request_text: fields.request, itinerary: fields.itinerary, quality_notes: fields.quality, style_id: id,
  });
  assert.equal(parseExampleMutation(form({ operation: "create", ...fields, style: "" })).fields.style_id, null);
  assert.equal(parseExampleMutation(form({ operation: "create", ...fields, style: "invalid" })), null);
  for (const name of ["title", "request", "itinerary", "quality"]) {
    assert.equal(parseExampleMutation(form({ operation: "create", ...fields, [name]: " " })), null);
  }
  assert.equal(parseExampleMutation(form({ operation: "delete", id })), null);
});

test("searches title, request and itinerary with a concurrent style filter and exact pagination", async () => {
  const requests = [];
  const created_at = "2026-11-29T17:02:07.123456+00:00";
  const admin = createClient("https://examples.invalid", "fixture", { auth: { persistSession: false }, global: {
    fetch(input, init) {
      requests.push({ url: new URL(input), method: init.method });
      return Promise.resolve(Response.json([{ id, created_at, display_id: 23 }], { headers: { "content-range": "10-10/11" } }));
    },
  } });
  const filters = parseExampleFilters({ q: "Park.", style: id, page: "2" });
  const result = await listSidequestExamples(admin, filters);
  const [request] = requests;
  const params = request.url.searchParams;
  assert.equal(request.method, "GET");
  assert.equal(params.get("style_id"), `eq.${id}`);
  assert.match(params.get("or"), /title\.imatch.*request_text\.imatch.*itinerary\.imatch/);
  assert.equal(params.get("offset"), "10");
  assert.equal(params.get("limit"), "10");
  assert.equal(params.get("order"), "created_at.desc,display_id.desc");
  assert.equal(result.count, 11);
  assert.equal(result.rows[0].display_id, 23);
  assert.equal(requests.length, 1);
  assert.equal(exampleListHref(filters, 1), `/sidequest-examples?q=Park.&style=${id}`);
  assert.equal(exampleListHref(filters, 2), `/sidequest-examples?q=Park.&style=${id}&page=2`);
});

test("displays stored IDs across pages even when there are gaps", async () => {
  for (const [page, expected] of [[1, [25, 23]], [2, [4]]]) {
    const rows = expected.map((display_id, index) => ({ id: String(index), display_id }));
    const admin = createClient("https://examples.invalid", "fixture", { auth: { persistSession: false }, global: {
      fetch() { return Promise.resolve(Response.json(rows, { headers: { "content-range": "0-1/11" } })); },
    } });
    const result = await listSidequestExamples(admin, parseExampleFilters({ page: String(page) }));
    assert.deepEqual(result.rows.map(({ display_id }) => display_id), expected);
  }
});

test("marks a page out of range when deleting its last matching example", async () => {
  const admin = createClient("https://examples.invalid", "fixture", { auth: { persistSession: false }, global: {
    fetch() { return Promise.resolve(Response.json([], { headers: { "content-range": "*/10" } })); },
  } });
  const result = await listSidequestExamples(admin, parseExampleFilters({ page: "2" }));
  assert.equal(result.outOfRange, true);
  assert.equal(result.count, 10);
});

test("isolates create, edit and delete to the curated examples table", async () => {
  const calls = [];
  const admin = createClient("https://examples.invalid", "fixture", { auth: { persistSession: false }, global: {
    fetch(input, init) { calls.push({ url: new URL(input), method: init.method, body: init.body && JSON.parse(init.body) }); return Promise.resolve(Response.json({ id })); },
  } });
  for (const [operation, result] of [["create", "saved"], ["update", "saved"], ["delete", "deleted"]]) {
    assert.equal(await mutateExample(admin, parseExampleMutation(form({ operation, id, confirm: "yes", ...fields }))), result);
  }
  assert.deepEqual(calls.map(({ method }) => method), ["POST", "PATCH", "DELETE"]);
  assert.ok(calls.every(({ url }) => url.pathname === "/rest/v1/sidequest_examples"));
  assert.deepEqual(calls[1].body, {
    title: fields.title, request_text: fields.request, itinerary: fields.itinerary, quality_notes: fields.quality, style_id: id,
  });
  assert.ok(calls.slice(1).every(({ url }) => url.searchParams.get("id") === `eq.${id}`));
});

test("example server action requires superadmin before any mutation", async () => {
  const stubs = {
    "@/lib/admin-access": "export const getSuperAdminApiAccess=()=>globalThis.exampleAccess;",
    "next/cache": "export const revalidatePath=()=>{};",
    "next/navigation": "export const redirect=(url)=>{throw new Error(url);};",
  };
  const hooks = registerHooks({ resolve(specifier, context, next) {
    if (stubs[specifier]) return { url: "data:text/javascript," + encodeURIComponent(stubs[specifier]), shortCircuit: true };
    return next(specifier === "@/lib/sidequest-examples" ? new URL("../lib/sidequest-examples.ts", import.meta.url).href : specifier, context);
  } });
  let saveExample;
  try { ({ saveExample } = await import("../app/(admin)/sidequest-examples/example-actions.ts")); } finally { hooks.deregister(); }
  try {
    for (const [status, redirect] of [[401,"/login"],[403,"/login?error=unauthorized"]]){
      globalThis.exampleAccess = { authorized: false, response: { status }, get admin() { assert.fail("Unauthorized write"); } };
      await assert.rejects(saveExample(form({ operation: "create", ...fields })), { message: redirect });
    }
    globalThis.exampleAccess = { authorized: true, admin: createClient("https://examples.invalid", "fixture", {
      auth: { persistSession: false }, global: { fetch: () => Promise.resolve(Response.json({ id })) },
    }) };
    await assert.rejects(saveExample(form({ operation: "delete", id, confirm: "yes", q: "Park", filterStyle: id, page: "2" })),
      { message: `/sidequest-examples?q=Park&style=${id}&page=2` });
    await assert.rejects(saveExample(form({ operation: "create", ...fields, q: "Park", filterStyle: id, page: "2" })),
      { message: `/sidequest-examples?q=Park&style=${id}` });
    await assert.rejects(saveExample(form({ operation: "update", id, ...fields })), { message: `/sidequest-examples?expanded=${id}` });
    await assert.rejects(saveExample(form({ operation: "create" })), { message: "/sidequest-examples?result=invalid" });
  } finally { delete globalThis.exampleAccess; }
});
