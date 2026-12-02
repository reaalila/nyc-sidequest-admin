// Run with node --conditions=react-server --test tests/generation-requests.test.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { createClient } from "@supabase/supabase-js";
import {
  getGenerationRequest,
  getRequestItineraryStyles,
  listGenerationRequests,
  parseRequestFilters,
  requestListHref,
} from "../lib/generation-requests.ts";

function fixture(...responses) {
  const calls = [];
  const admin = createClient("https://sidequest.invalid", "test-key", {
    auth: { persistSession: false },
    global: {
      fetch(request, init) {
        calls.push({ url: new URL(request), headers: new Headers(init.headers), method: init.method });
        return Promise.resolve(responses[calls.length - 1]);
      },
    },
  });
  return { admin, calls };
}

test("searches literal names globally and paginates ten requests with a stable sort and exact count", async () => {
  const profileId = "7d640a4e-16e9-477e-a61d-9be1d45f8bcb";
  const { admin, calls } = fixture(Response.json([{ id: profileId }]), Response.json([{ id: "request" }], {
    headers: { "content-range": "10-10/11" },
  }));
  const filters = parseRequestFilters({ q: " Village (East).* ", status: "succeeded", page: "2" });
  const result = await listGenerationRequests(admin, filters);
  const [profiles, { url, headers, method }] = calls;
  assert.match(profiles.url.searchParams.get("or"), /first_name\.imatch/);
  assert.equal(method, "GET");
  assert.equal(url.searchParams.get("or"), `(requester_id.in.(${profileId}))`);
  assert.equal(url.searchParams.has("status"), false);
  assert.equal(url.searchParams.get("order"), "started_at.desc,id.asc");
  assert.equal(url.searchParams.get("offset"), "10");
  assert.equal(url.searchParams.get("limit"), "10");
  assert.match(headers.get("prefer"), /count=exact/);
  assert.equal(url.searchParams.get("select"), "id,requester_id,started_at");
  assert.deepEqual(result, { rows: [{ id: "request" }], count: 11, outOfRange: false });
  assert.equal(requestListHref(filters, 1), "/generation-requests?q=Village+%28East%29.*");
  assert.equal(requestListHref(filters, 3), "/generation-requests?q=Village+%28East%29.*&page=3");
});

test("matches either displayed UUID prefix and returns zero for unmatched names", async () => {
  const empty = () => Response.json([], { headers: { "content-range": "*/0" } });
  const prefix = fixture(Response.json([]), empty());
  await listGenerationRequests(prefix.admin, parseRequestFilters({ q: "7d640a4e…" }));
  const filter = prefix.calls[1].url.searchParams.get("or");
  assert.match(filter, /and\(id.gte.7d640a4e-0000/);
  assert.match(filter, /and\(requester_id.gte.7d640a4e-0000/);
  const noMatch = fixture(Response.json([]), empty());
  const result = await listGenerationRequests(noMatch.admin, parseRequestFilters({ q: "Unmatched Name" }));
  assert.equal(result.count, 0);
  assert.equal(noMatch.calls[1].url.searchParams.get("id"), "is.null");
});

test("finds short and longer UUID prefixes on page one before paginating", async () => {
  const id = "ead5c920-16e9-477e-a61d-9be1d45f8bcb";
  const requesterId = "7d640a4e-16e9-477e-a61d-9be1d45f8bcb";
  for (const [input, column, lower, upper] of [
    [" EAD5 ", "id", "ead50000-0000-0000-0000-000000000000", "ead5ffff-ffff-ffff-ffff-ffffffffffff"],
    ["ead5c920-16E", "id", "ead5c920-16e0-0000-0000-000000000000", "ead5c920-16ef-ffff-ffff-ffffffffffff"],
    ["7D640", "requester_id", "7d640000-0000-0000-0000-000000000000", "7d640fff-ffff-ffff-ffff-ffffffffffff"],
  ]) {
    const row = { id, requester_id: requesterId };
    const { admin, calls } = fixture(Response.json([]), Response.json([row], {
      headers: { "content-range": "0-0/1" },
    }));
    const result = await listGenerationRequests(admin, parseRequestFilters({ q: input }));
    const { searchParams } = calls[1].url;
    assert.ok(searchParams.get("or").includes(`and(${column}.gte.${lower},${column}.lte.${upper})`));
    assert.equal(searchParams.get("offset"), "0");
    assert.deepEqual(result, { rows: [row], count: 1, outOfRange: false });
  }
});

test("clearing search reloads unfiltered page one and its exact count", async () => {
  const rows = Array.from({ length: 10 }, (_, index) => ({ id: String(index) }));
  const { admin, calls } = fixture(Response.json(rows, { headers: { "content-range": "0-9/21" } }));
  const filters = parseRequestFilters({ q: "  " });
  const result = await listGenerationRequests(admin, filters);
  assert.equal(requestListHref(filters), "/generation-requests");
  assert.equal(result.count, 21);
  assert.equal(calls[0].url.searchParams.get("offset"), "0");
  assert.equal(calls[0].url.searchParams.has("or"), false);
  assert.equal(calls[0].url.searchParams.has("id"), false);
});

test("uses exact ID lookup and treats an out-of-range page as a navigation result", async () => {
  const id = "7d640a4e-16e9-477e-a61d-9be1d45f8bcb";
  const { admin, calls } = fixture(Response.json({ code: "PGRST103" }, { status: 416 }));
  const filters = parseRequestFilters({ q: id, page: "3", status: ["invalid"] });
  assert.equal((await listGenerationRequests(admin, filters)).outOfRange, true);
  const { searchParams } = calls[0].url;
  assert.equal(searchParams.get("or"), `(id.eq.${id},requester_id.eq.${id})`);
  assert.equal(searchParams.has("user_request"), false);
  assert.equal(searchParams.has("status"), false);
});

test("loads details for one request with the pinned chain ID and handles a missing row", async () => {
  const id = "7d640a4e-16e9-477e-a61d-9be1d45f8bcb";
  const { admin, calls } = fixture(Response.json([]));
  assert.equal(await getGenerationRequest(admin, id), null);
  const { searchParams } = calls[0].url;
  assert.equal(searchParams.get("id"), `eq.${id}`);
  const select = searchParams.get("select");
  assert.match(select, /runs:prompt_chain_runs\(id,mix_position,chain_id,/);
  assert.match(select, /steps:prompt_chain_step_runs\([^()]+,definition:prompt_chain_steps\([^()]+\),attempts:llm_responses\(/);
  assert.match(select, /response_text,processing_ms/);
  assert.match(select, /requester_id/);
  assert.match(select, /model:llm_models\(name\)/);
  assert.doesNotMatch(select, /generated_outputs|photo|actual_input|actual_output|request_constraints/);
});

test("reads attempts through step runs and retains them across all steps", async () => {
  const id = "7d640a4e-16e9-477e-a61d-9be1d45f8bcb";
  const attempts = [
    { id: "attempt-1", step_run_id: "step-1", attempt_number: 1, status: "validation_error", processing_ms: null, response_text: "{ invalid" },
    { id: "attempt-2", step_run_id: "step-1", attempt_number: 2, status: "accepted", processing_ms: 1200, system_prompt: null, user_prompt: "Original\nrequest", response_text: "{\n  \"kept\": true\n}" },
    { id: "attempt-3", step_run_id: "step-3", attempt_number: 1, status: "accepted" },
  ];
  const steps = [{ id: "step-1" }, { id: "step-2" }, { id: "step-3" }];
  const { admin, calls } = fixture(Response.json([{
    id,
    runs: [{
      id: "run",
      steps: steps.map((step) => ({
        ...step,
        attempts: attempts.filter((attempt) => attempt.step_run_id === step.id),
      })),
    }],
  }]));
  const request = await getGenerationRequest(admin, id);
  assert.match(calls[0].url.searchParams.get("select"), /definition:prompt_chain_steps\([^()]+\),attempts:llm_responses\(/);
  assert.deepEqual(request.runs[0], { id: "run", steps, attempts });
});

test("logs the PostgREST error code and throws a generic error", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  const error = {
    code: "PGRST200",
    message: "Could not find a relationship in the schema cache",
    details: "No matching foreign key",
    hint: null,
  };
  const { admin } = fixture(Response.json(error, { status: 400 }));
  await assert.rejects(getGenerationRequest(admin, "7d640a4e-16e9-477e-a61d-9be1d45f8bcb"), {
    message: "Unable to load the generation request.",
  });
  assert.deepEqual(log.mock.calls[0].arguments, [
    "Unable to load generation request", { code: error.code },
  ]);
});

test("separates database errors from empty results", async (t) => {
  t.mock.method(console, "error", () => {});
  const { admin } = fixture(Response.json({ message: "Private failure details", code: "42501" }, { status: 403 }));
  await assert.rejects(listGenerationRequests(admin, parseRequestFilters({})), {
    message: "Unable to load generation requests.",
  });
});

test("matches saved profile names using only requester IDs in the request filter", async () => {
  const id = "7d640a4e-16e9-477e-a61d-9be1d45f8bcb";
  const {admin,calls} = fixture(Response.json([{id}]), Response.json([], { headers: { "content-range": "*/0" } }));
  await listGenerationRequests(admin, parseRequestFilters({q:"First Last"}));
  assert.equal(calls[0].url.pathname,"/rest/v1/profiles");
  assert.match(calls[0].url.searchParams.get("or"), /and\(first_name.imatch."First",last_name.imatch."Last"\)/);
  assert.match(calls[1].url.searchParams.get("or"), new RegExp(`requester_id.in.\\(${id}\\)`));
});

test("loads only recorded style associations for the request's mix and pinned chains", async () => {
  const { admin, calls } = fixture(Response.json([{ chain_id: "style-chain", style: { name: "Food & Coffee" } }]));
  const styles = await getRequestItineraryStyles(admin, "historical-mix", ["style-chain", "default-chain", "style-chain"]);
  assert.equal(styles.get("style-chain"), "Food & Coffee");
  assert.equal(styles.has("default-chain"), false);
  assert.equal(calls[0].url.searchParams.get("mix_id"), "eq.historical-mix");
  assert.equal(calls[0].url.searchParams.get("chain_id"), "in.(style-chain,default-chain)");
});
