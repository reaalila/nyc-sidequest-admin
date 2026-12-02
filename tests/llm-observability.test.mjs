import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { createClient } from "@supabase/supabase-js";

const hook = registerHooks({
  resolve(specifier, context, resolve) {
    return resolve(specifier === "./generation-requests" ? "./generation-requests.ts" : specifier, context);
  },
});
const {
  RESPONSE_STATUSES, getChainRun, getLlmResponse, getResponseRunStyleIds, listChainRuns, listLlmResponses,
  getOutputSnapshot, getTraceVoteCount, itineraryHref, itineraryPreview, llmListHref, parseLlmFilters, recordedTemperature, redactRequestConfig, responsePreview, stepFormatLabel,
} = await import("../lib/llm-observability.ts");
hook.deregister();

const id = "7d640a4e-16e9-477e-a61d-9be1d45f8bcb";

function fixture(...responses) {
  const calls = [];
  const admin = createClient("https://sidequest.invalid", "fixture-key", {
    auth: { persistSession: false },
    global: { fetch(input, init) {
      calls.push({ url: new URL(input), method: init.method, headers: new Headers(init.headers) });
      return Promise.resolve(responses[calls.length - 1]);
    } },
  });
  return { admin, calls };
}

test("searches execution or request UUIDs and paginates only the three list fields", async () => {
  const { admin, calls } = fixture(Response.json([], { headers: { "content-range": "15-15/39" } }));
  await listChainRuns(admin, { q: id, page: 2 });
  const { url, headers, method } = calls[0];
  const query = url.searchParams;
  assert.equal(method, "GET");
  assert.equal(query.get("offset"), "15");
  assert.equal(query.get("limit"), "15");
  assert.equal(query.get("order"), "started_at.desc,id.asc");
  assert.match(headers.get("prefer"), /count=exact/);
  assert.equal(query.get("or"), `(id.eq.${id},request_id.eq.${id})`);
  assert.equal(query.get("select"), "id,started_at,request_id");
});

test("returns the final nine executions on page three of 39", async () => {
  const rows = Array.from({ length: 9 }, (_, index) => ({ id: String(index) }));
  const { admin, calls } = fixture(Response.json(rows, { headers: { "content-range": "30-38/39" } }));
  assert.deepEqual(await listChainRuns(admin, { q: "", page: 3 }), { rows, count: 39, outOfRange: false });
  assert.equal(calls[0].url.searchParams.get("offset"), "30");
});

test("matches displayed UUID prefixes and avoids querying invalid ID searches", async () => {
  const { admin, calls } = fixture(Response.json([], { headers: { "content-range": "*/0" } }));
  await listChainRuns(admin, { q: "7d640a4e…", page: 1 });
  const lower = "7d640a4e-0000-0000-0000-000000000000";
  const upper = "7d640a4e-ffff-ffff-ffff-ffffffffffff";
  assert.equal(calls[0].url.searchParams.get("or"),
    `(and(id.gte.${lower},id.lte.${upper}),and(request_id.gte.${lower},request_id.lte.${upper}))`);
  assert.deepEqual(await listChainRuns(admin, { q: "invalid!", page: 1 }), { rows: [], count: 0, outOfRange: false });
  assert.equal(calls.length, 1);
});

test("matches short, uppercase, and post-hyphen prefixes in both UUID columns before pagination", async () => {
  for (const [q, lower, upper] of [
    ["  B92  ", "b9200000-0000-0000-0000-000000000000", "b92fffff-ffff-ffff-ffff-ffffffffffff"],
    ["EAD5", "ead50000-0000-0000-0000-000000000000", "ead5ffff-ffff-ffff-ffff-ffffffffffff"],
    ["7D640A4E-16E", "7d640a4e-16e0-0000-0000-000000000000", "7d640a4e-16ef-ffff-ffff-ffffffffffff"],
  ]) {
    const { admin, calls } = fixture(Response.json([], { headers: { "content-range": "*/0" } }));
    await listChainRuns(admin, { q, page: 1 });
    const params = calls[0].url.searchParams;
    assert.equal(params.get("or"),
      `(and(id.gte.${lower},id.lte.${upper}),and(request_id.gte.${lower},request_id.lte.${upper}))`);
    assert.equal(params.get("offset"), "0");
    assert.equal(params.get("limit"), "15");
  }
});

test("shows recorded step formats and derives a compact preview without changing the raw response", () => {
  assert.deepEqual(["text", "json", "1", null].map(stepFormatLabel), ["Text", "JSON", "—", "—"]);
  const raw = JSON.stringify({ title: "Historic Homes and Quiet Greens", stops: [] }, null, 2);
  const compact = '{ "title": "Historic Homes and Quiet Greens", "stops": [] }';
  assert.equal(responsePreview(raw), compact);
  assert.equal(responsePreview("```json\n" + raw + "\n```"), compact);
  assert.equal(responsePreview("```json\n" + raw), compact);
  assert.equal(responsePreview("{broken\n JSON"), "{broken JSON");
  assert.equal(responsePreview(null), "—");
  assert.equal(responsePreview("x".repeat(200)), `${"x".repeat(180)}…`);
});

test("itinerary preview uses only a few words from the stored tagline", () => {
  assert.equal(itineraryPreview("A quiet weekend walk through the village\n\n2 hours\n\nStop 1"), "A quiet weekend walk through the...");
  assert.equal(itineraryPreview("Quiet greens\n\nStop 1"), "Quiet greens");
});

test("combines the run, status, and retry filters with literal response search and preserves them across pages", async () => {
  const { admin, calls } = fixture(Response.json([], { headers: { "content-range": "*/0" } }));
  const filters = parseLlmFilters({ run: id, q: 'reply, "quoted".*', status: "parse_error", attempt: "retry" }, RESPONSE_STATUSES);
  await listLlmResponses(admin, filters);
  const query = calls[0].url.searchParams;
  assert.equal(query.get("chain_run_id"), `eq.${id}`);
  assert.equal(query.get("status"), "eq.parse_error");
  assert.equal(query.get("limit"), "15");
  assert.equal(query.get("attempt_number"), "gt.1");
  const pattern = JSON.stringify('reply, "quoted"\\.\\*');
  assert.equal(query.get("or"), `(response_text.imatch.${pattern},user_prompt.imatch.${pattern},system_prompt.imatch.${pattern},associated_ids.imatch.${pattern})`);
  assert.equal(query.get("select"), "id,started_at,llm_model_id,request_id,requester_id,step_id,chain_run_id,response_excerpt");
  assert.doesNotMatch(query.get("select"), /user_prompt|system_prompt|request_config/);
  const next = new URL(llmListHref("/llm-responses", filters, 2), "https://sidequest.invalid");
  assert.equal(next.searchParams.get("run"), id);
  assert.equal(next.searchParams.get("attempt"), "retry");
  assert.equal(next.searchParams.get("q"), filters.q);
  assert.equal(next.searchParams.get("page"), "2");
});

test("keeps historical responses visible with no fake registry IDs before migration", async () => {
  const { admin, calls } = fixture(Response.json({ code: "PGRST205" }, { status: 404 }),
    Response.json([{ id, started_at: "2026-11-29T00:00:00Z", response_text: '{"title":"Recorded"}',
      step: { definition: { id }, run: { request_id: id, request: { requester_id: null } } } }],
    { headers: { "content-range": "0-0/1" } }));
  const result = await listLlmResponses(admin, parseLlmFilters({}, []));
  assert.equal(result.registryReady, false);
  assert.equal(result.rows[0].llm_model_id, null);
  assert.equal(result.rows[0].step_id, id);
  assert.equal(result.rows[0].response_excerpt, '{"title":"Recorded"}');
  assert.equal(calls[1].url.pathname, "/rest/v1/llm_responses");
});

test("loads one chain and response with the real foreign-key paths, keeping incomplete traces readable", async () => {
  const chain = { id, status: "succeeded", error_code: "observability_incomplete", output: null, steps: [] };
  const chains = fixture(Response.json([chain]));
  assert.deepEqual(await getChainRun(chains.admin, id), chain);
  const chainQuery = chains.calls[0].url.searchParams;
  assert.equal(chainQuery.get("id"), `eq.${id}`);
  assert.equal(chainQuery.get("steps.order"), "started_at.asc,execution_number.asc,id.asc");
  assert.match(chainQuery.get("select"), /slot:prompt_chain_mix_slots\(chain:prompt_chains\(.+definitions:prompt_chain_steps/);
  assert.match(chainQuery.get("select"), /steps:prompt_chain_step_runs\([^()]+,definition:prompt_chain_steps\([^()]+\),attempts:llm_responses\(/);

  assert.match(chainQuery.get("select"), /definition:prompt_chain_steps\([^()]+input_type,output_type\)/);

  const attempt = { id, status: "provider_error", response_text: null, system_prompt: null,
    step: { run: { mix_id: id, chain_id: id } } };
  const attempts = fixture(Response.json([attempt]), Response.json([]));
  assert.deepEqual(await getLlmResponse(attempts.admin, id), { ...attempt, itineraryStyle: null });
  const responseQuery = attempts.calls[0].url.searchParams;
  assert.equal(responseQuery.get("id"), `eq.${id}`);
  assert.match(responseQuery.get("select"), /system_prompt,user_prompt,request_config/);
});

test("shows a style only from an exact recorded mix and chain association", async () => {
  const chain = "359be957-2284-489a-b573-a764476e564d";
  const response = { id, system_prompt: null, step: { run: { mix_id: id, chain_id: chain } } };
  const { admin, calls } = fixture(Response.json([response]), Response.json([{ style: { name: "Hidden Gems" } }]));
  assert.equal((await getLlmResponse(admin, id)).itineraryStyle, "Hidden Gems");
  assert.equal(calls[1].url.pathname, "/rest/v1/itinerary_mix_entries");
  assert.equal(calls[1].url.searchParams.get("mix_id"), `eq.${id}`);
  assert.equal(calls[1].url.searchParams.get("chain_id"), `eq.${chain}`);
});

test("redacts credential fields in request configuration while preserving model settings", () => {
  assert.deepEqual(redactRequestConfig({
    temperature: 0,
    responseMimeType: "application/json",
    headers: { Authorization: "private" },
    options: [{ api_key: "private", maxOutputTokens: 999 }],
  }), {
    temperature: 0,
    responseMimeType: "application/json",
    headers: "[Redacted]",
    options: [{ api_key: "[Redacted]", maxOutputTokens: 999 }],
  });
});

test("itinerary links use the saved SideQuest or the exact generated snapshot", async () => {
  const saved = { id: "output-1", sidequest_id: "sidequest-1" };
  const draft = { id: "output-2", sidequest_id: null, rendered_guide: "Stored itinerary" };
  assert.equal(itineraryHref(id, saved), "/sidequests/sidequest-1");
  assert.equal(itineraryHref(id, draft), `/llm-prompt-chains/${id}/itineraries/output-2`);
  const { admin, calls } = fixture(Response.json([draft]));
  assert.deepEqual(await getOutputSnapshot(admin, id, draft.id), draft);
  assert.equal(calls[0].url.searchParams.get("chain_run_id"), `eq.${id}`);
  assert.equal(calls[0].url.searchParams.get("id"), "eq.output-2");
});

test("saved votes use an exact count and an unsaved output skips the query", async () => {
  const { admin, calls } = fixture(new Response(null, { headers: { "content-range": "*/0" } }));
  assert.equal(await getTraceVoteCount(admin, null), null);
  assert.equal(calls.length, 0);
  assert.equal(await getTraceVoteCount(admin, id), 0);
  assert.equal(calls[0].method, "HEAD");
  assert.equal(calls[0].url.searchParams.get("sidequest_id"), `eq.${id}`);
  assert.match(calls[0].headers.get("prefer"), /count=exact/);
});

test("temperature preserves recorded zero and leaves missing or invalid values blank", () => {
  assert.equal(recordedTemperature(0), 0);
  assert.equal(recordedTemperature(0.35), 0.35);
  assert.equal(recordedTemperature(null), null);
  assert.equal(recordedTemperature("0"), null);
});

test("maps candidate runs by both historical mix and chain and skips missing or ambiguous matches", async () => {
  const runs = [
    { id: "a", mix_id: "old", chain_id: "one" },
    { id: "b", mix_id: "old", chain_id: "two" },
    { id: "c", mix_id: "new", chain_id: "one" },
    { id: "d", mix_id: "new", chain_id: "two" },
    { id: "e", mix_id: "new", chain_id: "legacy" },
  ];
  const entries = [
    { mix_id: "old", chain_id: "one", style_id: "parks" },
    { mix_id: "old", chain_id: "two", style_id: "arts" },
    { mix_id: "new", chain_id: "one", style_id: "parks" },
    { mix_id: "new", chain_id: "two", style_id: "arts" },
    { mix_id: "new", chain_id: "two", style_id: "other" },
  ];
  const { admin, calls } = fixture(Response.json(runs), Response.json(entries));
  assert.deepEqual([...await getResponseRunStyleIds(admin, ["a", "a", "b", "c", "d", "e"])],
    [["a", "parks"], ["b", "arts"], ["c", "parks"]]);
  assert.equal(calls[0].url.searchParams.get("id"), "in.(a,b,c,d,e)");
  assert.equal(calls[1].url.searchParams.get("mix_id"), "in.(old,new)");
});

test("response search preserves text matching and supports ID prefixes on the legacy path", async () => {
  const { admin, calls } = fixture(Response.json({ code: "PGRST205" }, { status: 404 }),
    Response.json([], { headers: { "content-range": "*/0" } }));
  await listLlmResponses(admin, parseLlmFilters({ q: "  EAD5 ", run: id }, []));
  const [registry, legacy] = calls.map(({ url }) => url.searchParams);
  assert.match(registry.get("or"), /associated_ids\.imatch\./);
  assert.match(legacy.get("or"), /user_prompt\.imatch\./);
  assert.match(legacy.get("or"), /and\(id\.gte\.ead50000-0000/);
  assert.match(legacy.get("or"), /and\(chain_run_id\.gte\.ead50000-0000/);
  assert.equal(legacy.get("chain_run_id"), `eq.${id}`);
  assert.equal(legacy.get("offset"), "0");
  assert.equal(legacy.get("limit"), "15");
});
