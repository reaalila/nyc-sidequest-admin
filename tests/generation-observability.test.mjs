// Run with node --conditions=react-server --test tests/generation-observability.test.mjs
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { createClient } from "@supabase/supabase-js";

const state = { attempts: [] };
const mocks = {
  "@/lib/admin-access": "export const getSuperAdminApiAccess = async () => " +
    "globalThis.sidequestTestState.access;",
  "@google/genai": "export class GoogleGenAI { models = { generateContent: async (input) => {" +
    "const state = globalThis.sidequestTestState; state.attempts.push(input);" +
    "const result = state.responder ? await state.responder(input) : state.responses.shift(); if (result instanceof Error) throw result; return result; } }; }",
};
globalThis.sidequestTestState = state;

const hook = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (Object.hasOwn(mocks, specifier)) {
      return nextResolve(`data:text/javascript,${encodeURIComponent(mocks[specifier])}`, context);
    }
    if (specifier === "@/lib/generation-observability" || specifier === "@/lib/configured-itinerary" || specifier === "@/lib/admin-wikimedia-photo") {
      return nextResolve(new URL(`../lib/${specifier.split("/").at(-1)}.ts`, import.meta.url).href, context);
    }
    return nextResolve(specifier === "next/server" ? "next/server.js" : specifier, context);
  },
});
const { POST: generate } = await import("../app/api/admin/sidequests/generate/route.ts");
const { POST: save } = await import("../app/api/admin/sidequests/route.ts");
const { GET: lookupPhoto } = await import("../app/api/admin/sidequests/photo/route.ts");
hook.deregister();

const itinerary = {
  title: "Riverside Ramble",
  tagline: "A quiet river walk",
  stops: [
    {
      place: "Riverside Park",
      neighborhood: "Morningside Heights",
      activity: "Follow the tree lined paths and find a quiet viewpoint overlooking the Hudson River.",
      durationMinutes: 20,
      estimatedCostUsd: 0,
      walkMinutesToNext: 5,
    },
    {
      place: "Grant's Tomb",
      neighborhood: "Morningside Heights",
      activity: "Walk around the monument and study the granite exterior from the surrounding public plaza.",
      durationMinutes: 20,
      estimatedCostUsd: 0,
      walkMinutesToNext: 0,
    },
  ],
};
const userRequest = "Plan a free one hour walk near Columbia for $0.";
const outputId = "7d640a4e-16e9-477e-a61d-9be1d45f8bcb";
const model = "gemini-3.5-flash-lite";

function fixture({ responses = [], blockedOutput = false, owned = true, seededModel = model, version = 1 } = {}) {
  const calls = [];
  const steps = [
    { id: "generate-step", kind: "llm", provider_key: "google", model_identifier: seededModel },
    ...(version === 2
      ? [{ id: "review-step", kind: "llm", provider_key: "google", model_identifier: seededModel }]
      : []),
    { id: "validate-step", kind: "code" },
    { id: "format-step", kind: "code" },
  ].map((step, index) => ({ ...step, position: index + 1 }));
  state.attempts = [];
  state.responses = [...responses];
  state.responder = null;
  const admin = createClient("https://sidequest.invalid", "mock-key", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      async fetch(request, init) {
        const url = new URL(request);
        const table = url.pathname.split("/").at(-1);
        const method = init.method;
        calls.push({ table, method, params: url.searchParams, body: init.body && JSON.parse(init.body) });
        if (method === "GET") {
          const results = {
            active_prompt_chain_mix: { mix_id: `mix-v${version}`, revision: 2 },
            prompt_chain_mixes: { slug: "sidequest-default" },
            prompt_chain_mix_slots: [
              { position: 1, chain_id: `chain-v${version}`, prompt_chains: { slug: "sidequest-itinerary", version } },
            ],
            prompt_chain_steps: steps,
          };
          if (table === "generated_outputs") {
            return owned ? Response.json({ id: outputId }) : Response.json({ code: "PGRST116" }, { status: 406 });
          }
          assert.ok(Object.hasOwn(results, table), `Unexpected GET to ${table}`);
          return Response.json(results[table]);
        }
        if (table === "sidequests") return Response.json({ id: "saved", is_published: false });
        if (table === "sidequest_generation_prompts") return new Response(null, { status: 201 });
        if (table === "generated_outputs") {
          return blockedOutput
            ? Response.json({ code: "42501" }, { status: 403 })
            : Response.json({ id: outputId });
        }
        return Response.json({ id: `${table}-${calls.length}` });
      },
    },
  });
  state.access = { authorized: true, admin, userId: "superadmin" };
  return calls;
}

function post(body) {
  return new Request("https://sidequest.invalid", { method: "POST", body: JSON.stringify(body) });
}

test("Version 1 still completes with one Gemini call and its original three steps", async () => {
  const calls = fixture({ responses: [{ text: JSON.stringify(itinerary) }] });
  const response = await generate(post({ request: userRequest }));
  assert.equal(response.status, 200);
  assert.equal(state.attempts.length, 1);
  assert.equal(state.attempts[0].config.systemInstruction, undefined);
  assert.equal(calls.find((call) => call.table === "prompt_chain_runs").body.chain_id, "chain-v1");
  assert.deepEqual(calls.filter((call) => call.table === "prompt_chain_step_runs" && call.method === "POST")
    .map((call) => call.body.step_id), ["generate-step", "validate-step", "format-step"]);
});

test("Version 2 sends the exact first response to Gemini review and saves the refined output", async () => {
  const rawDraft = JSON.stringify({ ...itinerary, title: "First draft" }, null, 2);
  const rawRefinement = JSON.stringify({ ...itinerary, title: "Refined route" });
  const calls = fixture({
    version: 2,
    responses: [
      { text: rawDraft, responseId: "draft-provider-id" },
      { text: rawRefinement, responseId: "review-provider-id" },
    ],
  });
  const response = await generate(post({ request: userRequest }));
  assert.equal(response.status, 200);
  const { draft } = await response.json();
  assert.equal(draft.title, "Refined route");
  assert.match(draft.guide, /45 min.*estimated/);
  assert.equal(draft.outputId, outputId);
  assert.equal(state.attempts.length, 2);
  assert.ok(state.attempts[0].contents.includes(userRequest));
  assert.ok(state.attempts[1].contents.includes(userRequest));
  assert.ok(state.attempts[1].contents.includes('"budgetLimit":0'));
  assert.ok(state.attempts[1].contents.endsWith(rawDraft));
  assert.match(state.attempts[1].config.systemInstruction, /Do not claim to have verified/);

  const chain = calls.find((call) => call.table === "prompt_chain_runs").body;
  assert.equal(chain.chain_id, "chain-v2");
  assert.equal(chain.mix_id, "mix-v2");
  assert.equal(calls.find((call) => call.table === "generation_requests").body.mix_id, "mix-v2");
  const steps = calls.filter((call) => call.table === "prompt_chain_step_runs" && call.method === "POST");
  assert.deepEqual(steps.map((call) => call.body.step_id),
    ["generate-step", "review-step", "validate-step", "format-step"]);
  assert.ok(steps.every((call) => call.body.chain_id === "chain-v2"));
  assert.equal(steps[1].body.actual_input.draftResponseText, rawDraft);

  const starts = calls.filter((call) => call.table === "llm_responses" && call.method === "POST");
  assert.deepEqual(starts.map((call) => call.body.step_run_id),
    steps.slice(0, 2).map((call) => `prompt_chain_step_runs-${calls.indexOf(call) + 1}`));
  assert.deepEqual(starts.map((call) => call.body.attempt_number), [1, 1]);
  assert.deepEqual(starts.map((call) => call.body.user_prompt), state.attempts.map((attempt) => attempt.contents));
  assert.equal(starts[1].body.system_prompt, state.attempts[1].config.systemInstruction);
  const completions = calls.filter((call) => call.table === "llm_responses" && call.method === "PATCH");
  assert.deepEqual(completions.map((call) => [call.body.status, call.body.response_text]), [
    ["accepted", rawDraft], ["accepted", rawRefinement],
  ]);
  const output = calls.find((call) => call.table === "generated_outputs");
  assert.equal(output.body.response_id, completions[1].params.get("id").slice(3));
  assert.equal(output.body.itinerary.title, draft.title);
  assert.equal((await save(post(draft))).status, 201);
  assert.deepEqual(calls.find((call) => call.table === "generated_outputs" && call.method === "PATCH").body,
    { sidequest_id: "saved" });
});

test("Version 2 retries draft and review errors against their own step runs", async () => {
  const rawDraft = JSON.stringify(itinerary);
  const calls = fixture({
    version: 2,
    responses: [
      { text: "invalid JSON" },
      { text: rawDraft },
      { text: JSON.stringify({ ...itinerary, stops: [] }) },
      { text: rawDraft },
    ],
  });
  assert.equal((await generate(post({ request: userRequest }))).status, 200);
  const attempts = calls.filter((call) => call.table === "llm_responses" && call.method === "POST");
  assert.deepEqual(attempts.map((call) => call.body.attempt_number), [1, 2, 1, 2]);
  assert.equal(attempts[0].body.step_run_id, attempts[1].body.step_run_id);
  assert.equal(attempts[2].body.step_run_id, attempts[3].body.step_run_id);
  assert.notEqual(attempts[0].body.step_run_id, attempts[2].body.step_run_id);
  assert.ok(state.attempts[3].contents.includes(rawDraft));
  assert.match(state.attempts[3].contents, /RETRY INSTRUCTIONS/);
  assert.deepEqual(calls.filter((call) => call.table === "llm_responses" && call.method === "PATCH")
    .map((call) => call.body.status), ["parse_error", "accepted", "validation_error", "accepted"]);
});

test("Version 2 fails when review fails even after a valid draft", async (t) => {
  t.mock.method(console, "error", () => {});
  const calls = fixture({
    version: 2,
    responses: [{ text: JSON.stringify(itinerary) }, Object.assign(new Error("provider unavailable"), { status: 503 })],
  });
  const response = await generate(post({ request: userRequest }));
  assert.equal(response.status, 503);
  assert.equal(state.attempts.length, 2);
  assert.deepEqual(calls.filter((call) => call.table === "llm_responses" && call.method === "PATCH")
    .map((call) => call.body.status), ["accepted", "provider_error"]);
  assert.equal(calls.some((call) => call.table === "generated_outputs"), false);
  assert.equal(calls.findLast((call) => call.table === "generation_requests").body.status, "failed");
});

test("Version 2 exhausts each step's retries without saving an output", async () => {
  const invalid = { text: "invalid JSON" };
  const valid = { text: JSON.stringify(itinerary) };
  for (const scenario of [
    { responses: [invalid, invalid, invalid], error: "draft_attempts_exhausted" },
    { responses: [valid, invalid, invalid, invalid], error: "attempts_exhausted" },
  ]) {
    const calls = fixture({ version: 2, responses: scenario.responses });
    assert.equal((await generate(post({ request: userRequest }))).status, 422);
    assert.equal(state.attempts.length, scenario.responses.length);
    assert.equal(calls.some((call) => call.table === "generated_outputs"), false);
    const failure = calls.findLast((call) => call.table === "generation_requests");
    assert.equal(failure.body.status, "failed");
    assert.equal(failure.body.error_code, scenario.error);
  }
});

test("an invalid selected Version 2 configuration never invokes Version 1", async (t) => {
  t.mock.method(console, "error", () => {});
  const calls = fixture({ version: 2, seededModel: "wrong-model" });
  assert.equal((await generate(post({ request: userRequest }))).status, 503);
  assert.equal(state.attempts.length, 0);
  assert.equal(calls.some((call) => call.table === "prompt_chain_runs"), false);
  assert.equal(calls.findLast((call) => call.table === "generation_requests").body.status, "failed");
});

test("records invalid JSON, a validation failure, and an accepted retry before save", async () => {
  const calls = fixture({
    responses: [
      { text: "bad JSON" },
      { text: JSON.stringify({ ...itinerary, stops: [] }) },
      { text: JSON.stringify(itinerary), responseId: "gemini-response", modelVersion: "provider-version" },
    ],
  });
  const response = await generate(post({ request: userRequest }));
  assert.equal(response.status, 200);
  const { draft } = await response.json();
  assert.equal(draft.outputId, outputId);
  assert.equal(draft.title, itinerary.title);
  assert.equal(calls.some((call) => call.table === "sidequests"), false);
  const attempts = calls.filter((call) => call.table === "llm_responses");
  assert.deepEqual(attempts.filter((call) => call.method === "POST").map((call) => call.body.user_prompt),
    state.attempts.map((attempt) => attempt.contents));
  assert.match(state.attempts[2].contents, /RETRY INSTRUCTIONS/);
  const completed = attempts.filter((call) => call.method === "PATCH").map((call) => call.body);
  assert.deepEqual(completed.map((row) => row.status), ["parse_error", "validation_error", "accepted"]);
  assert.equal(completed[0].response_text, "bad JSON");
  assert.equal(completed[2].response_metadata.modelVersion, "provider-version");
  assert.ok(completed.every((row) => row.processing_ms >= 0));
  const stepStarts = calls.filter((call) => call.table === "prompt_chain_step_runs" && call.method === "POST");
  assert.deepEqual(stepStarts.map((call) => [call.body.step_id, call.body.execution_number]), [
    ["generate-step", 1], ["validate-step", 1], ["validate-step", 2], ["validate-step", 3], ["format-step", 1],
  ]);

  const saved = await save(post({ ...draft, title: "Edited title" }));
  assert.equal(saved.status, 201);
  const lookup = calls.find((call) => call.table === "generated_outputs" && call.method === "GET");
  assert.equal(lookup.params.get("prompt_chain_runs.generation_requests.requester_id"), "eq.superadmin");
  assert.equal(lookup.params.get("prompt_chain_runs.generation_requests.user_request"), `eq.${userRequest}`);
  const link = calls.find((call) => call.table === "generated_outputs" && call.method === "PATCH");
  assert.equal(link.params.get("sidequest_id"), "is.null");
  assert.deepEqual(link.body, { sidequest_id: "saved" });
});

test("records a provider failure without creating an output or retrying it", async (t) => {
  t.mock.method(console, "error", () => {});
  const calls = fixture({ responses: [Object.assign(new Error("provider details"), { status: 503 })] });
  const response = await generate(post({ request: userRequest }));
  assert.equal(response.status, 503);
  assert.equal(state.attempts.length, 1);
  const failure = calls.find((call) => call.table === "llm_responses" && call.method === "PATCH").body;
  assert.equal(failure.status, "provider_error");
  assert.equal(failure.error_code, "gemini_http_503");
  assert.equal(calls.some((call) => call.table === "generated_outputs"), false);
  assert.equal(calls.findLast((call) => call.table === "generation_requests").body.status, "failed");
});

test("returns the original itinerary and a warning if history cannot be persisted", async (t) => {
  t.mock.method(console, "error", () => {});
  const calls = fixture({ responses: [{ text: JSON.stringify(itinerary) }], blockedOutput: true });
  const response = await generate(post({ request: userRequest }));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("X-SideQuest-Observability"), "incomplete");
  const { draft } = await response.json();
  assert.equal(draft.title, itinerary.title);
  assert.equal(draft.outputId, undefined);
  assert.equal(calls.findLast((call) => call.table === "generation_requests").body.error_code,
    "observability_incomplete");
  assert.equal((await save(post(draft))).status, 201);
});

test("retains exhausted retries without an output", async () => {
  const calls = fixture({ responses: [{ text: "invalid" }, { text: "invalid" }, { text: "invalid" }] });
  const response = await generate(post({ request: userRequest }));
  assert.equal(response.status, 422);
  assert.equal(calls.filter((call) => call.table === "llm_responses" && call.method === "PATCH").length, 3);
  assert.equal(calls.some((call) => call.table === "generated_outputs"), false);
  assert.equal(calls.findLast((call) => call.table === "generation_requests").body.error_code,
    "attempts_exhausted");
});

test("a seed mismatch preserves the app's Gemini model without falsely attributing a chain run", async (t) => {
  t.mock.method(console, "error", () => {});
  const calls = fixture({
    responses: [{ text: JSON.stringify(itinerary) }],
    seededModel: "a-different-model",
  });
  const response = await generate(post({ request: userRequest }));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("X-SideQuest-Observability"), "incomplete");
  assert.equal(state.attempts[0].model, model);
  assert.equal(calls.some((call) => call.table === "prompt_chain_runs"), false);
  assert.equal(calls.find((call) => call.table === "generation_requests").body.request_constraints.mixExecuted,
    false);
});

test("refuses to link a different user's output while retaining the saved draft", async (t) => {
  t.mock.method(console, "error", () => {});
  const calls = fixture({ owned: false });
  const result = await save(post({
    title: itinerary.title, guide: "An editable guide", userRequest,
    prompt: "Itinerary instructions ".repeat(10), modelName: model, outputId,
  }));
  assert.equal(result.status, 201);
  assert.equal(result.headers.get("X-SideQuest-Observability"), "incomplete");
  assert.equal(calls.some((call) => call.table === "generated_outputs" && call.method === "PATCH"), false);
});

test("denied callers reach neither Gemini nor the database", async () => {
  const calls = fixture();
  state.access = { authorized: false, response: new Response(null, { status: 403 }) };
  assert.equal((await generate(post({ request: userRequest }))).status, 403);
  assert.equal((await save(post({}))).status, 403);
  assert.equal(state.attempts.length, 0);
  assert.equal(calls.length, 0);
});

const originalKey = process.env.GEMINI_API_KEY;
process.env.GEMINI_API_KEY = "test-key";
test.after(() => {
  if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY = originalKey;
  delete globalThis.sidequestTestState;
});

const previewMixId = "11111111-1111-4111-8111-111111111111";
const styleIds = ["22222222-2222-4222-8222-222222222222", "33333333-3333-4333-8333-333333333333"];
const configuredModel = "gemini-registered-test";
const modelId = "44444444-4444-4444-8444-444444444444";

function enablePreview(t) {
  const values = {
    NODE_ENV: "development",
    NEXT_PUBLIC_SUPABASE_URL: "https://isolated.invalid",
    SIDEQUEST_ADMIN_MIX_PREVIEW: "1",
    SIDEQUEST_ADMIN_MIX_ISOLATED_ORIGIN: "https://isolated.invalid",
  };
  const originals = Object.fromEntries(Object.keys(values).map((key) => [key, process.env[key]]));
  Object.assign(process.env, values);
  t.after(() => {
    for (const [key, value] of Object.entries(originals)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    state.responder = null;
  });
}

function previewFixture({ configuration = [0], invalid = "", failingSlot = 0, identicalReview = false, strict = false } = {}) {
  const calls = [];
  const slots = configuration.map((style, index) => ({
    position: index + 1, chain_id: `chain-${style}`,
    chain: { slug: `itinerary-style-${styleIds[style]}`, version: 3, name: style ? "Shopping & Markets" : "Food & Coffee" },
  }));
  const entries = [...new Set(configuration)].map((style) => ({
    style_id: styleIds[style], chain_id: `chain-${style}`, style: { slug: style ? "shopping-and-markets" : "food-and-coffee", archived_at: null },
    itinerary_count: configuration.filter((item) => item === style).length,
  }));
  const routeFor = (slot, stage) => JSON.stringify({
    ...itinerary, title: `${stage} slot ${slot}`, stops: itinerary.stops.map((stop) => ({
      ...stop, place: `${stop.place} ${slot}`, estimatedCostUsd: strict ? 5 : 0,
    })),
  }, null, 2);
  state.attempts = [];
  let running = 0, peak = 0;
  state.responder = async (input) => {
    running++;
    peak = Math.max(peak, running);
    try {
      await new Promise((resolve) => setTimeout(resolve, 4));
      const numbered = Number(input.contents.match(/Candidate slot (\d+):/)?.[1] ?? input.contents.match(/Draft slot (\d+)/)?.[1]);
      if (input.contents.startsWith("DRAFT")) {
        if (numbered === failingSlot) return Object.assign(new Error("provider unavailable"), { status: 503 });
        return { text: routeFor(numbered, "Draft") };
      }
      assert.ok(input.contents.includes(routeFor(numbered, "Draft")));
      return { text: routeFor(identicalReview ? 1 : numbered, "Reviewed") };
    } finally {
      running--;
    }
  };
  const admin = createClient("https://isolated.invalid", "fixture", {
    auth: { persistSession: false }, global: { async fetch(request, init) {
      const url = new URL(request);
      const table = url.pathname.split("/").at(-1);
      const params = url.searchParams, method = init.method;
      calls.push({ table, method, params, body: init.body && JSON.parse(init.body) });
      if (method === "GET") {
        if (table === "active_prompt_chain_mix") return Response.json({ mix_id: previewMixId, revision: 15 });
        if (table === "prompt_chain_mixes" && params.get("select") === "slug") return Response.json({ slug: "published-style-mix" });
        if (table === "prompt_chain_mixes") return Response.json(invalid === "missing" ? [] : [{ id: previewMixId, slug: params.has("slug") ? "itinerary-admin-draft" : "published-style-mix", version: 7 }]);
        if (table === "prompt_chain_mix_slots") {
          return Response.json(params.get("select")?.includes("!inner")
            ? slots.map((slot) => ({ ...slot, prompt_chains: slot.chain })) : slots);
        }
        if (table === "itinerary_mix_entries") return Response.json(entries);
        if (table === "llm_models") return Response.json(invalid === "model" ? [] : [
          { id: modelId, provider_model_id: configuredModel, supports_temperature: true, provider: { provider_key: "google" } },
        ]);
        if (table === "prompt_chain_steps") {
          const chain = params.get("chain_id").slice(3);
          const names = ["Generate itinerary draft", "Review and refine itinerary", "Parse and validate itinerary", "Format draft"];
          return Response.json(names.map((name, index) => ({
            id: `${chain}-step-${index + 1}`, name: invalid === "code" && index === 3 ? "Arbitrary code" : name,
            position: index + 1, kind: index < 2 ? "llm" : "code", provider_key: index < 2 ? "google" : null,
            input_type: index === 3 ? "json" : "text", output_type: index === 3 ? "text" : "json",
            model_identifier: index < 2 ? configuredModel : null, configured_temperature: index === 0 ? 0 : null,
            system_prompt_template: index < 2 ? `Stored system ${chain} ${index}` : null,
            user_prompt_template: index === 0 ? `DRAFT ${chain}: {{user_request}} / {{constraints}}`
              : index === 1 ? (invalid === "template" ? "Missing draft {{user_request}} {{constraints}}" : `REVIEW ${chain}: {{user_request}} / {{constraints}} / {{draft_response}}`) : null,
          })));
        }
        assert.fail(`Unexpected GET ${table}`);
      }
      if (["save_sidequest_preview_candidate", "save_admin_active_sidequest_candidate"].includes(table)) return Response.json({ sidequest_id: "saved-candidate", is_published: false, has_photo: false });
      if (invalid === "finalize" && table === "generation_requests" && method === "PATCH") return Response.json({ code: "PGRST116" }, { status: 406 });
      return Response.json({ id: `${table}-${calls.length}` });
    } },
  });
  state.access = { authorized: true, admin, userId: styleIds[0] };
  return { calls, peak: () => peak, routeFor };
}

for (const configuration of [[0], [0, 1], [0, 0]]) {
  test(`runs pinned mix slots ${configuration.join(",")} with real validation, formatting and separate trace IDs`, async (t) => {
    enablePreview(t);
    const { calls, peak, routeFor } = previewFixture({ configuration });
    const res = await generate(post({ request: userRequest, mixId: previewMixId }));
    const result = await res.json();
    assert.equal(res.status, 200, JSON.stringify(result));
    assert.equal(result.status, "succeeded");
    assert.deepEqual(result.candidates.map(({ slot }) => slot), configuration.map((_, index) => index + 1));
    assert.deepEqual(result.candidates.map(({ style }) => style.id), configuration.map((index) => styleIds[index]));
    assert.equal(new Set(result.candidates.map(({ chainRunId }) => chainRunId)).size, configuration.length);
    assert.equal(new Set(result.candidates.map(({ outputId }) => outputId)).size, configuration.length);
    for (const candidate of result.candidates) {
      assert.equal(candidate.requestId, result.requestId);
      assert.equal(candidate.draft.title, `Reviewed slot ${candidate.slot}`);
      assert.match(candidate.draft.guide, /45 min.*estimated/);
    }
    assert.equal(state.attempts.length, configuration.length * 2);
    assert.ok(state.attempts.every(({ model, config }) => model === configuredModel && config.systemInstruction.startsWith("Stored system")));
    assert.ok(state.attempts.filter(({ contents }) => contents.startsWith("DRAFT")).every(({ config }) => config.temperature === 0));
    configuration.forEach((_, index) => assert.ok(state.attempts.some(({ contents }) => contents.startsWith("REVIEW") && contents.includes(routeFor(index + 1, "Draft")))));
    const starts = calls.filter(({ table, method }) => table === "llm_responses" && method === "POST");
    assert.ok(starts.every(({ body }) => body.llm_model_id === modelId && body.system_prompt.startsWith("Stored system")));
    const finished = calls.filter(({ table, method }) => table === "prompt_chain_step_runs" && method === "PATCH");
    assert.equal(finished.length, configuration.length * 4);
    assert.equal(finished.filter(({ body }) => body.actual_output.guide).length, configuration.length);
    assert.equal(calls.filter(({ table, method }) => table === "generated_outputs" && method === "POST").length, configuration.length);
    assert.ok(!calls.some(({ table }) => table === "sidequests" || table === "active_prompt_chain_mix"));
    assert.equal(peak(), configuration.length);
  });
}

test("limits concurrent slots to two while preserving order and successful siblings", async (t) => {
  enablePreview(t);
  const { calls, peak } = previewFixture({ configuration: [0, 1, 0], failingSlot: 2 });
  const response = await generate(post({ request: userRequest, mixId: previewMixId }));
  const { status, candidates } = await response.json();
  assert.equal(status, "partially_succeeded");
  assert.deepEqual(candidates.map(({ slot, status: outcome }) => [slot, outcome]), [[1, "succeeded"], [2, "failed"], [3, "succeeded"]]);
  assert.equal(peak(), 2);
  assert.equal(calls.filter(({ table, method }) => table === "prompt_chain_runs" && method === "POST").length, 3);
  assert.equal(calls.filter(({ table, method }) => table === "generated_outputs" && method === "POST").length, 2);
  assert.ok(calls.some(({ table, body }) => table === "llm_responses" && body?.status === "provider_error"));
});

test("rejects repeated destination sets and retries only the review step", async (t) => {
  enablePreview(t);
  const { calls } = previewFixture({ configuration: [0, 0], identicalReview: true });
  const { status, candidates } = await (await generate(post({ request: userRequest, mixId: previewMixId }))).json();
  assert.equal(status, "partially_succeeded");
  assert.equal(candidates.filter(({status})=>status==="succeeded").length, 1);
  assert.equal(state.attempts.filter(({contents})=>contents.startsWith("DRAFT")).length, 2);
  assert.ok(state.attempts.some(({contents})=>contents.includes("Another candidate uses the same destinations")));
  assert.ok(calls.some(({ table, body }) => table === "llm_responses" && body?.status === "validation_error"));
});

test("validates every slot before Gemini and rejects missing or unsupported draft configuration", async (t) => {
  enablePreview(t);
  for (const options of [{ invalid: "missing" }, { invalid: "code" }, { invalid: "model" }, { invalid: "template" },
    { configuration: [] }, { configuration: [0, 1, 0, 1, 0, 1, 0, 1] }]) {
    const { calls } = previewFixture(options);
    const response = await generate(post({ request: userRequest, mixId: previewMixId }));
    assert.equal(response.status, 400, JSON.stringify(options));
    assert.equal(state.attempts.length, 0);
    assert.ok(calls.every(({ method }) => method === "GET"));
  }
});

test("enforces consumer-style exclusive budgets in the new path", async (t) => {
  enablePreview(t);
  const { calls } = previewFixture({ strict: true });
  const result = await (await generate(post({ request: "Plan a walk near Columbia under $10.", mixId: previewMixId }))).json();
  assert.equal(result.status, "failed");
  assert.ok(calls.some(({ table, body }) => table === "llm_responses" && body?.status === "validation_error"));
  assert.ok(!calls.some(({ table }) => table === "generated_outputs"));
});

test("preview remains disabled for the shared project and succeeds via the transactional save contract in isolation", async (t) => {
  enablePreview(t);
  const { calls } = previewFixture();
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://odymdditqcbrherjkhln.supabase.co";
  process.env.SIDEQUEST_ADMIN_MIX_ISOLATED_ORIGIN = process.env.NEXT_PUBLIC_SUPABASE_URL;
  assert.equal((await generate(post({ request: userRequest, mixId: previewMixId }))).status, 404);
  assert.equal(calls.length, 0);
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://isolated.invalid";
  process.env.SIDEQUEST_ADMIN_MIX_ISOLATED_ORIGIN = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const result = await save(post({ candidateMode: true, outputId, title: "Reviewed route", guide: "Edited guide", prompt: "untrusted" }));
  assert.equal(result.status, 201);
  assert.deepEqual(await result.json(), { id: "saved-candidate", isPublished: false, hasPhoto: false });
  assert.deepEqual(calls.map(({ table }) => table), ["save_sidequest_preview_candidate"]);
  assert.deepEqual(calls[0].body, { candidate_id: outputId, actor_id: styleIds[0], edited_title: "Reviewed route", edited_guide: "Edited guide", cover_photo: null });
});

test("flagged normal generation still returns the default draft and pins the pointer once", async (t) => {
  t.mock.method(console, "error", () => {});
  const previous = process.env.SIDEQUEST_ADMIN_ACTIVE_MIX;
  process.env.SIDEQUEST_ADMIN_ACTIVE_MIX = "1";
  t.after(() => previous === undefined ? delete process.env.SIDEQUEST_ADMIN_ACTIVE_MIX : process.env.SIDEQUEST_ADMIN_ACTIVE_MIX = previous);
  const calls = fixture({ version: 2, responses: [{ text: JSON.stringify(itinerary) }, { text: JSON.stringify(itinerary) }] });
  const response = await generate(post({ request: userRequest }));
  assert.equal(response.status, 200);
  assert.ok((await response.json()).draft);
  assert.equal(calls.filter(({ table }) => table === "active_prompt_chain_mix").length, 1);
});

test("flagged active styles return independently traced results and use the active save RPC", async (t) => {
  const previous = process.env.SIDEQUEST_ADMIN_ACTIVE_MIX;
  process.env.SIDEQUEST_ADMIN_ACTIVE_MIX = "1";
  t.after(() => previous === undefined ? delete process.env.SIDEQUEST_ADMIN_ACTIVE_MIX : process.env.SIDEQUEST_ADMIN_ACTIVE_MIX = previous);
  const { calls, routeFor } = previewFixture({ configuration: [0, 1] });
  const response = await generate(post({ request: userRequest }));
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.status, "succeeded");
  assert.equal(result.candidates.length, 2);
  assert.notEqual(result.candidates[0].outputId, result.candidates[1].outputId);
  const parent = calls.find(({ table, method }) => table === "generation_requests" && method === "POST");
  assert.equal(parent.body.mix_id, previewMixId);
  assert.equal(parent.body.request_constraints.mode, "admin_active_mix");
  assert.equal(parent.body.request_constraints.mixRevision, 15);
  assert.deepEqual(calls.filter(({ table, method }) => table === "prompt_chain_runs" && method === "POST")
    .map(({ body }) => [body.request_id, body.mix_id, body.mix_position]), [[result.requestId, previewMixId, 1], [result.requestId, previewMixId, 2]]);
  assert.equal(calls.filter(({ table, method }) => table === "prompt_chain_step_runs" && method === "PATCH").length, 8);
  assert.equal(state.attempts.length, 4);
  for (const { config } of state.attempts) {
    assert.match(config.systemInstruction, /tagline of one to six words/);
    assert.match(config.systemInstruction, /activity sentence of 12 to 25 words/);
    assert.match(config.systemInstruction, /Set the final walk to 0/);
  }
  assert.ok(state.attempts.some(({ contents }) => contents.startsWith("REVIEW") && contents.includes(routeFor(2, "Draft"))));
  const saved = await save(post({ candidateMode: true, activeCandidate: true, outputId, title: "Reviewed", guide: "Edited guide" }));
  assert.equal(saved.status, 201);
  assert.equal(calls.at(-1).table, "save_admin_active_sidequest_candidate");
  for (const invalid of ["model", "finalize"]) {
    previewFixture({ invalid });
    const failure = await generate(post({ request: userRequest }));
    assert.equal(failure.status, 503);
    assert.equal((await failure.json()).candidates, undefined);
    if (invalid === "model") assert.equal(state.attempts.length, 0);
  }
});

test("the normal route rejects style mixes with the active flag off and preserves partial successes with it on", async (t) => {
  const previous = process.env.SIDEQUEST_ADMIN_ACTIVE_MIX;
  t.after(() => previous === undefined ? delete process.env.SIDEQUEST_ADMIN_ACTIVE_MIX : process.env.SIDEQUEST_ADMIN_ACTIVE_MIX = previous);
  delete process.env.SIDEQUEST_ADMIN_ACTIVE_MIX;
  previewFixture();
  assert.equal((await generate(post({ request: userRequest }))).status, 503);
  assert.equal(state.attempts.length, 0);
  assert.equal((await save(post({ candidateMode: true, activeCandidate: true, outputId, title: "Reviewed", guide: "Edited guide" }))).status, 404);
  process.env.SIDEQUEST_ADMIN_ACTIVE_MIX = "1";
  previewFixture({ configuration: [0, 1], failingSlot: 2 });
  const response = await generate(post({ request: userRequest }));
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.status, "partially_succeeded");
  assert.deepEqual(result.candidates.map(({ status }) => status), ["succeeded", "failed"]);
});

test("Commons lookup skips assumed authors and unsupported licenses, and saves a compatible original with its attribution", async (t) => {
  const previous = process.env.SIDEQUEST_ADMIN_ACTIVE_MIX;
  process.env.SIDEQUEST_ADMIN_ACTIVE_MIX = "1";
  t.after(() => previous === undefined ? delete process.env.SIDEQUEST_ADMIN_ACTIVE_MIX : process.env.SIDEQUEST_ADMIN_ACTIVE_MIX = previous);
  const { calls } = previewFixture();
  const info = {
    mime: "image/jpeg", thumburl: "https://thumb.wikimedia.org/example.jpg",
    url: "https://upload.wikimedia.org/wikipedia/commons/a/ab/Example.jpg",
    descriptionurl: "https://commons.wikimedia.org/wiki/File:Example.jpg",
    extmetadata: { Artist: { value: "<a>Jane &amp; Alex</a>" }, Attribution: { value: "Example Archive" },
      LicenseShortName: { value: "CC BY-SA 2.5" },
      LicenseUrl: { value: "http://creativecommons.org/licenses/by-sa/2.5/" } },
  };
  const assumed = { ...info, extmetadata: { ...info.extmetadata,
    Artist: { value: "No machine-readable author provided. <a>WindowsWizard12</a> assumed (based on copyright claims)." } } };
  const incompatible = { ...info, extmetadata: { ...info.extmetadata, LicenseShortName: { value: "CC BY-NC 4.0" } } };
  let eligible = true;
  t.mock.method(globalThis, "fetch", async () => Response.json({ query: { pages: Object.fromEntries(
    (eligible ? [assumed, incompatible, info] : [assumed, incompatible]).map((item, i) => [i, { imageinfo: [item] }]),
  ) } }));
  const find = () => lookupPhoto(new Request("https://fixture.invalid/photo?place=Abingdon%20Square%20Park"));
  const { photo } = await (await find()).json();
  assert.deepEqual(photo, {
    place: "Abingdon Square Park", url: info.url, sourceUrl: info.descriptionurl,
    credit: "Jane & Alex · Example Archive", license: "CC BY-SA 2.5", licenseUrl: "https://creativecommons.org/licenses/by-sa/2.5/",
  });
  const draft = { candidateMode: true, activeCandidate: true, outputId, title: "Reviewed route", guide: "Edited guide" };
  const rejected = await save(post({ ...draft, photo: { ...photo, credit: "No machine-readable author provided." } }));
  assert.equal(rejected.status, 400);
  assert.equal((await rejected.json()).code, "invalid_photo_attribution");
  assert.equal(calls.length, 0);
  assert.equal((await save(post({ ...draft, photo }))).status, 201);
  assert.deepEqual(calls.at(-1).body.cover_photo, photo);
  eligible = false;
  const { photo: noPhoto } = await (await find()).json();
  assert.equal(noPhoto, null);
  assert.equal((await save(post({ ...draft, photo: noPhoto }))).status, 201);
  assert.equal(calls.at(-1).body.cover_photo, null);
});

test("active generation executes three, five and seven pinned slots and rejects eight before writes", async (t) => {
  const previous = process.env.SIDEQUEST_ADMIN_ACTIVE_MIX;
  process.env.SIDEQUEST_ADMIN_ACTIVE_MIX = "1";
  t.after(() => previous === undefined ? delete process.env.SIDEQUEST_ADMIN_ACTIVE_MIX : process.env.SIDEQUEST_ADMIN_ACTIVE_MIX = previous);
  for (const total of [3, 5, 7]) {
    const configuration = Array.from({ length: total }, (_, i) => i % 2);
    const { calls, peak } = previewFixture({ configuration });
    const response = await generate(post({ request: userRequest }));
    const result = await response.json();
    assert.equal(response.status, 200);
    assert.equal(result.status, "succeeded");
    assert.deepEqual(result.candidates.map(c => c.slot), configuration.map((_, i) => i + 1));
    assert.equal(new Set(result.candidates.map(c => c.outputId)).size, total);
    assert.equal(new Set(result.candidates.map(c => c.draft.title)).size, total);
    assert.ok(result.candidates.every((c, i) => c.style.id === styleIds[configuration[i]]));
    assert.equal(state.attempts.length, total * 2);
    assert.equal(peak(), 2);
    const inserts = (table) => calls.filter(c => c.table === table && c.method === "POST");
    assert.equal(inserts("generation_requests").length, 1);
    assert.equal(inserts("prompt_chain_runs").length, total);
    assert.equal(inserts("prompt_chain_step_runs").length, total * 4);
    assert.equal(inserts("llm_responses").length, total * 2);
    assert.equal(inserts("generated_outputs").length, total);
    assert.ok(!calls.some(c => c.table === "sidequests"));
  }
  const { calls } = previewFixture({ configuration: [0, 1, 0, 1, 0, 1, 0, 1] });
  assert.equal((await generate(post({ request: userRequest }))).status, 503);
  assert.equal(state.attempts.length, 0);
  assert.ok(calls.every(({ method }) => method === "GET"));
});

test("expired generation budget returns and records every planned slot without sending a provider request", async (t) => {
  enablePreview(t);
  const timeout = AbortSignal.timeout;
  t.mock.method(AbortSignal, "timeout", (ms) => ms > 200_000
    ? AbortSignal.abort(new Error("Fixture deadline")) : timeout(ms));
  const { calls } = previewFixture({ configuration: [0, 1, 0, 1, 0, 1, 0] });
  const response = await generate(post({ request: userRequest, mixId: previewMixId }));
  const result = await response.json();
  assert.equal(response.status, 200);
  assert.equal(result.status, "failed");
  assert.equal(result.candidates.length, 7);
  assert.ok(result.candidates.every(c => c.status === "failed" && /ran out of generation time/.test(c.error)));
  assert.equal(state.attempts.length, 0);
  assert.equal(calls.filter(c => c.table === "prompt_chain_runs" && c.body?.error_code === "candidate_deadline_exceeded").length, 7);
});
