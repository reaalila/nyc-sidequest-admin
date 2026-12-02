import assert from "node:assert/strict";
import test from "node:test";
import { createClient } from "@supabase/supabase-js";
import { listDictionary, mutateDictionary, parseDictionaryMutation } from "../lib/dictionary.ts";

const id = "7d640a4e-16e9-477e-a61d-9be1d45f8bcb";
const term = { operation: "create", name: " Leafy ", termTypeId: id,
  definition: " Covered with leaves. ", exampleSentence: " The path led through a leafy square. " };
function form(fields) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

function client(response) {
  const calls = [];
  const admin = createClient("https://dictionary.invalid", "fixture", { auth: { persistSession: false }, global: {
    fetch(input, options) {
      calls.push({ url: new URL(input), method: options.method, body: options.body });
      return Promise.resolve(response);
    },
  } });
  return { admin, calls };
}

test("validates the dictionary payloads without a priority field", () => {
  assert.deepEqual(parseDictionaryMutation("terms", form(term)), {
    operation: "create", fields: { name: "Leafy", term_type_id: id,
      definition: "Covered with leaves.", example_sentence: "The path led through a leafy square." },
  });
  assert.equal(parseDictionaryMutation("terms", form({ ...term, termTypeId: "missing" })), null);
  assert.equal(parseDictionaryMutation("terms", form({ ...term, exampleSentence: " " })), null);
  assert.deepEqual(parseDictionaryMutation("term_types", form({ operation: "update", id, name: " Phrase " })),
    { operation: "update", id, fields: { name: "Phrase" } });
});

test("searches term text literally with pagination and loads the real type relationship", async () => {
  const { admin, calls } = client(Response.json([], { headers: { "content-range": "10-10/11" } }));
  await listDictionary(admin, "terms", "walk (quiet)", 2);
  const query = calls[0].url.searchParams;
  assert.equal(query.get("offset"), "10");
  assert.equal(query.get("limit"), "10");
  assert.match(query.get("select"), /type:term_types\(name\)/);
  assert.equal(query.get("order"), "created_at.desc,id.asc");
  const literal = JSON.stringify("walk \\(quiet\\)");
  assert.equal(query.get("or"), `(name.imatch.${literal},definition.imatch.${literal},example_sentence.imatch.${literal})`);
});

test("honors referenced type restrictions and identifies a missing schema", async () => {
  const rejected = client(Response.json({ code: "23001" }, { status: 409 }));
  assert.equal(await mutateDictionary(rejected.admin, "term_types", { operation: "delete", id }), "in-use");
  assert.equal(rejected.calls[0].method, "DELETE");
  assert.equal(rejected.calls[0].url.searchParams.get("id"), `eq.${id}`);
  const missingType = client(Response.json({ code: "23503" }, { status: 409 }));
  assert.equal(await mutateDictionary(missingType.admin, "terms", parseDictionaryMutation("terms", form(term))), "missing-type");
  const missingSchema = client(Response.json({ code: "PGRST205" }, { status: 404 }));
  assert.equal((await listDictionary(missingSchema.admin, "term_types", "", 1)).pending, true);
});

test("reads exact related term counts for the visible type page", async () => {
  const rows = [{ id, name: "Phrase", terms: [{ count: 1 }] },
    { id: "359be957-2284-489a-b573-a764476e564d", name: "Noun", terms: [{ count: 0 }] }];
  const { admin, calls } = client(Response.json(rows, { headers: { "content-range": "0-1/2" } }));
  const result = await listDictionary(admin, "term_types", "ph", 1);
  assert.equal(result.count, 2);
  assert.deepEqual(result.rows.map((row) => row.terms[0].count), [1, 0]);
  assert.equal(calls[0].url.pathname, "/rest/v1/term_types");
  assert.equal(calls[0].url.searchParams.get("order"), "created_at.desc,id.asc");
  assert.equal(calls[0].url.searchParams.get("name"), "imatch.ph");
  assert.match(calls[0].url.searchParams.get("select"), /(?:^|,)terms\(count\)$/);
  assert.equal(calls[0].url.searchParams.get("limit"), "20");
});

test("creates and edits terms without writing the stored priority", async () => {
  for (const operation of ["create", "update"]) {
    const { admin, calls } = client(Response.json({ id }));
    const mutation = parseDictionaryMutation("terms", form({ ...term, operation, id,
      ...(operation === "update" ? { priority: "0" } : {}) }));
    assert.equal(await mutateDictionary(admin, "terms", mutation), "saved");
    assert.equal(calls[0].method, operation === "update" ? "PATCH" : "POST");
    assert.equal(calls[0].url.searchParams.get("id"), operation === "update" ? `eq.${id}` : null);
    assert.equal("priority" in JSON.parse(calls[0].body), false);
  }
});

test("returns the final term on page two and handles removal of that page", async () => {
  const row = { id, name: "Wander" };
  const second = client(Response.json([row], { headers: { "content-range": "10-10/11" } }));
  assert.deepEqual(await listDictionary(second.admin, "terms", "", 2),
    { pending: false, rows: [row], count: 11, outOfRange: false });
  assert.equal(second.calls[0].url.searchParams.get("offset"), "10");
  const afterDelete = client(Response.json({ code: "PGRST103" }, { status: 416 }));
  assert.equal((await listDictionary(afterDelete.admin, "terms", "", 2)).outOfRange, true);
});
