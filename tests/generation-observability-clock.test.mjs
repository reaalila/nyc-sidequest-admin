import assert from "node:assert/strict";
import test from "node:test";
import { createClient } from "@supabase/supabase-js";
import { GenerationObservability } from "../lib/generation-observability.ts";

test("a fast formatting step finishes using the same clock as its insert", async (t) => {
  const appTime = Date.parse("2026-11-29T02:42:48.360Z");
  const databaseTime = appTime + 54;
  const wall = t.mock.method(Date, "now", () => appTime);
  const writes = [];
  let persistedStart;
  const admin = createClient("https://sidequest.invalid", "mock-key", {
    auth: { persistSession: false },
    global: {
      fetch(input, init) {
        const url = new URL(input);
        assert.equal(url.pathname, "/rest/v1/prompt_chain_step_runs");
        const payload = JSON.parse(init.body);
        writes.push(payload);
        if (init.method === "POST") {
          persistedStart = payload.started_at ? Date.parse(payload.started_at) : databaseTime;
        } else {
          assert.equal(url.searchParams.get("id"), "eq.format-step");
          assert.equal(url.searchParams.get("status"), "eq.running");
          if (Date.parse(payload.finished_at) < persistedStart) {
            return Promise.resolve(Response.json({ code: "23514" }, { status: 400 }));
          }
        }
        return Promise.resolve(Response.json({ id: "format-step" }));
      },
    },
  });

  const recorder = new GenerationObservability(admin);
  const event = await recorder.start("prompt_chain_step_runs", { step_id: "format" });
  wall.mock.mockImplementation(() => appTime - 1000);
  const recorded = await recorder.finish(event, "succeeded", { actual_output: { title: "Test itinerary" } });

  assert.equal(recorded, true);
  assert.equal(recorder.incomplete, false);
  assert.equal(Date.parse(writes[0].started_at), appTime);
  assert.ok(Date.parse(writes[1].finished_at) >= appTime);
  assert.deepEqual(writes[1].actual_output, { title: "Test itinerary" });
});
