import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { numberedStyles, parseMixMutation, parseStyleMutation, pipelineMutationResult } from "../lib/itinerary-pipeline.ts";

import { suggestStyleSlug } from "../lib/style-slug.ts";

const style = "359be957-2284-489a-b573-a764476e564d";
const newStyle = "1c3263ff-4c46-414d-94db-39cb342e31cd";
const mix = "7d640a4e-16e9-477e-a61d-9be1d45f8bcb";
function form(fields) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

test("validates real style configuration fields and requires confirmation for archive", () => {
  const create = { operation: "create", slug: "budget-friendly", name: "Budget-Friendly", description: "Budget outings",
    draft: "Prioritize no-cost stops", review: "Recalculate budget" };
  assert.deepEqual(parseStyleMutation(form(create)), { operation: "create", target: null, payload: {
    slug: "budget-friendly", name: create.name, description: create.description, draft: create.draft, review: create.review,
  } });
  assert.equal(parseStyleMutation(form({ ...create, review: "" })), null);
  assert.equal(parseStyleMutation(form({ operation: "archive", target: style })), null);
  assert.equal(parseStyleMutation(form({ operation: "archive", target: style, confirm: "yes" })).target, style);
  assert.equal(parseStyleMutation(form({ operation: "edit-step", target: style, step: "bad", system: "System", user: "User" })), null);
});

test("keeps rows and display numbers in creation order through filtering", () => {
  const rows = numberedStyles([
    { id: style, name: "Arts & Culture", slug: "arts-and-culture", description: "", chain_id: mix },
    { id: mix, name: "Budget-Friendly Adventures", slug: "budget-friendly", description: "", chain_id: style },
    { id: newStyle, name: "Arts & Culture (Copy)", slug: "arts-and-culture-copy", description: "", chain_id: newStyle },
  ]);
  assert.deepEqual(rows.map(({ number }) => number), ["01", "02", "03"]);
  assert.equal(rows.filter(({ style }) => style.id === newStyle)[0].number, "03");
});

test("suggests available slugs and validates the exact submitted slug", () => {
  const entry = { operation: "duplicate", target: style, name: "Arts & Culture (Copy)", description: "Copied description" };
  assert.equal(parseStyleMutation(form({ ...entry, slug: "custom-slug" })).payload.slug, "custom-slug");
  for (const slug of ["", "Custom-Slug", "custom--slug", " custom-slug ", "x".repeat(81)]) {
    assert.equal(parseStyleMutation(form({ ...entry, slug })), null);
  }
  assert.equal(suggestStyleSlug(entry.name, ["arts-and-culture-copy"]), "arts-and-culture-copy-2");
  assert.equal(suggestStyleSlug("Café & Art (Copy)", []), "cafe-and-art-copy");
  assert.equal(suggestStyleSlug("a".repeat(120), ["a".repeat(80)]).length, 80);
});

test("validates mix counts, requires explicit confirmation, and retains the expected draft revision", () => {
  const add = { operation: "add", expected: mix, target: style, count: "3" };
  assert.deepEqual(parseMixMutation(form(add)), { operation: "add", expected: mix, target: style, requested_count: 3 });
  for (const count of ["", "0", "8", "11", "2.5", "-1"]) assert.equal(parseMixMutation(form({ ...add, count })), null);
  assert.equal(parseMixMutation(form({ ...add, count: "7" })).requested_count, 7);
  assert.equal(parseMixMutation(form({ ...add, operation: "remove" })), null);
  assert.equal(parseMixMutation(form({ ...add, operation: "remove", confirm: "yes" })).requested_count, null);
  assert.equal(parseMixMutation(form({ ...add, expected: "bad" })), null);
  assert.equal(parseMixMutation(form({ ...add, operation: "update", style: newStyle })).replacement, newStyle);
  assert.equal(parseMixMutation(form({ ...add, operation: "update", style: "bad" })), null);
  assert.equal(pipelineMutationResult({ code: "40001" }), "stale");
  assert.equal(pipelineMutationResult({ code: "23503" }), "in-use");
});

test("server actions deny unauthorized callers and call only the scoped admin RPC for valid commands", async () => {
  const stubs = {
    "@/lib/admin-access": "export const getSuperAdminApiAccess=()=>globalThis.pipelineAccess;",
    "@/lib/configured-itinerary": "export class InvalidItineraryMix extends Error {}; export const loadConfiguredItineraryMix=(_admin,id,source)=>globalThis.pipelineValidate(id,source,InvalidItineraryMix);",
    "next/cache": "export const revalidatePath=()=>{};",
    "next/navigation": "export const redirect=(url)=>{throw new Error(url);};",
  };
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (stubs[specifier]) return { url: "data:text/javascript," + encodeURIComponent(stubs[specifier]), shortCircuit: true };
      if (specifier === "@/lib/itinerary-mix-limits.mjs") return next(new URL("../lib/itinerary-mix-limits.mjs", import.meta.url).href, context);
      return next(specifier === "@/lib/itinerary-pipeline" ? new URL("../lib/itinerary-pipeline.ts", import.meta.url).href : specifier, context);
    },
  });
  let actions;
  try {
    actions = await import("../app/(admin)/(pipeline)/pipeline-actions.ts");
  } finally {
    hooks.deregister();
  }
  try {
    const add = form({ operation: "add", expected: mix, target: style, count: "1" });
    const edit = form({ operation: "edit-step", target: style, step: mix, system: "System", user: "User", source: "steps" });
    globalThis.pipelineAccess = { authorized: false, response: { status: 403 },
      get admin() { assert.fail("Unauthorized action accessed the database client"); } };
    await assert.rejects(actions.saveMix(add), { message: "/login?error=unauthorized" });
    await assert.rejects(actions.activateMix(form({})), { message: "/login?error=unauthorized" });
    await assert.rejects(actions.saveStyle(edit), { message: "/login?error=unauthorized" });
    const calls = [];
    let entries = [];
    globalThis.pipelineAccess = { authorized: true, userId: style, admin: {
      from(table) { return {
        select() { return this; }, eq() { return this; }, order() { return this; },
        limit() { return this; }, range() { return this; }, maybeSingle() { return this; },
        overrideTypes() { return { data: table === "prompt_chain_mixes" ? { id: mix, version: 10 } : entries }; },
      }; },
      async rpc(fn, mutation) { calls.push({ fn, mutation }); return { error: null, data: style }; },
    } };
    await assert.rejects(actions.saveMix(add), { message: "/itinerary-mix?result=saved" });
    await assert.rejects(actions.saveMix(form({ operation: "add", expected: mix, target: style, count: "8" })),
      { message: "/itinerary-mix?result=candidate-limit" });
    await assert.rejects(actions.saveStyle(edit), { message: `/itinerary-styles/${style}?result=saved` });
    entries = [{ id: style, style_id: style, itinerary_count: 1 }, { id: mix, style_id: mix, itinerary_count: 6 }];
    const replace = { operation: "update", expected: mix, target: style, style: newStyle, count: "1" };
    await assert.rejects(actions.saveMix(form({ ...replace, count: "2" })), { message: "/itinerary-mix?result=candidate-limit" });
    await assert.rejects(actions.saveMix(form({ ...replace, style: mix })), { message: "/itinerary-mix?result=duplicate" });
    await assert.rejects(actions.saveMix(form(replace)), { message: "/itinerary-mix?result=saved" });
    await assert.rejects(actions.saveMix(form({ ...replace, style })), { message: "/itinerary-mix?result=saved" });
    await assert.rejects(actions.saveMix(form({ ...replace, operation: "remove", confirm: "yes" })), { message: "/itinerary-mix?result=saved" });
    assert.deepEqual(calls, [
      { fn: "manage_itinerary_mix", mutation: { operation: "add", expected: mix, target: style, requested_count: 1 } },
      { fn: "manage_itinerary_style", mutation: { operation: "edit-step", target: style, payload: { step_id: mix, system: "System", user: "User" } } },
      { fn: "replace_itinerary_mix_style", mutation: { operation: "update", expected: mix, target: style, requested_count: 1, replacement: newStyle } },
      { fn: "manage_itinerary_mix", mutation: { operation: "update", expected: mix, target: style, requested_count: 1 } },
      { fn: "manage_itinerary_mix", mutation: { operation: "remove", expected: mix, target: style, requested_count: null } },
    ]);
    const duplicateAttempts = [];
    let existingNames = [{ id: style }];
    const baseFrom = globalThis.pipelineAccess.admin.from;
    globalThis.pipelineAccess.admin.from = (table) => table === "itinerary_styles" ? {
      select() { return this; },
      filter(column, op, value) {
        assert.equal(column, "name");
        assert.equal(op, "imatch");
        assert.equal(value, String.raw`^[[:space:]]*Arts & Culture \(Copy\)[[:space:]]*$`);
        return this;
      },
      limit() { return { data: existingNames, error: null }; },
    } : baseFrom(table);
    globalThis.pipelineAccess.admin.rpc = async (fn, mutation) => {
      assert.equal(fn, "manage_itinerary_style");
      assert.equal(mutation.operation, "duplicate");
      assert.equal(mutation.target, style);
      duplicateAttempts.push(mutation.payload.slug);
      return duplicateAttempts.length === 1 ? { error: { code: "23505" } } : { error: null, data: newStyle };
    };
    const duplicate = form({ operation: "duplicate", target: style, source: "steps",
      name: "  Arts & Culture (Copy)  ", description: "Copied description", slug: "custom-slug" });
    await assert.rejects(actions.saveStyle(duplicate), { message: `/itinerary-styles/${style}?result=duplicate-style-name` });
    assert.deepEqual(duplicateAttempts, []);
    existingNames = [];
    await assert.rejects(actions.saveStyle(duplicate), { message: `/itinerary-styles/${style}?result=duplicate-style-slug` });
    assert.deepEqual(duplicateAttempts, ["custom-slug"]);
    duplicate.set("slug", "custom-slug-2");
    await assert.rejects(actions.saveStyle(duplicate), { message: `/itinerary-styles/${newStyle}?result=saved` });
    assert.deepEqual(duplicateAttempts, ["custom-slug", "custom-slug-2"]);
    const update = form({ operation: "update", target: style, name: "  Refined Name  ", description: "Line one\nLine two", slug: "forged" });
    assert.deepEqual(parseStyleMutation(update).payload, { name: "Refined Name", description: "Line one\nLine two" });
    const writes = [];
    let renamedNameTaken = true;
    let archiveError = "23503";
    globalThis.pipelineAccess.admin.from = (table) => table === "itinerary_styles" ? {
      select(columns) { this.columns = columns; return this; },
      filter() { return this; },
      neq(column, value) { assert.deepEqual([column, value], ["id", style]); return this; },
      limit() { return { data: renamedNameTaken ? [{ id: newStyle }] : [] }; },
      eq(column, value) { assert.deepEqual([column, value], ["id", style]); return this; },
      is() { return this; },
      maybeSingle() { assert.equal(this.columns, "slug"); return { data: { slug: "stored-slug" } }; },
    } : baseFrom(table);
    globalThis.pipelineAccess.admin.rpc = async (fn, mutation) => {
      writes.push({ fn, mutation });
      return { data: style, error: fn === "archive_itinerary_style_if_unused_in_active_mix" && archiveError ? { code: archiveError } : null };
    };
    await assert.rejects(actions.saveStyle(update), { message: `/itinerary-styles?action=update&style=${style}&result=duplicate-style-name` });
    assert.deepEqual(writes, []);
    renamedNameTaken = false;
    await assert.rejects(actions.saveStyle(update), { message: "/itinerary-styles?result=saved" });
    assert.deepEqual(writes[0], { fn: "manage_itinerary_style", mutation: {
      operation: "update", target: style, payload: { name: "Refined Name", description: "Line one\nLine two", slug: "stored-slug" },
    } });
    const archive = form({ operation: "archive", target: style, confirm: "yes" });
    await assert.rejects(actions.saveStyle(archive), { message: `/itinerary-styles?action=archive&style=${style}&result=archive-in-use` });
    archiveError = "PGRST202";
    await assert.rejects(actions.saveStyle(archive), { message: `/itinerary-styles?action=archive&style=${style}&result=archive-unavailable` });
    archiveError = "XX000";
    await assert.rejects(actions.saveStyle(archive), { message: `/itinerary-styles?action=archive&style=${style}&result=archive-failed` });
    archiveError = null;
    await assert.rejects(actions.saveStyle(archive), { message: "/itinerary-styles?result=archived" });
    assert.ok(writes.slice(1).every(({ fn, mutation }) => fn === "archive_itinerary_style_if_unused_in_active_mix" && mutation.target === style));
    const activation = { confirm: "yes", draft: mix, expected: newStyle, revision: "3" };
    const pointerUpdates = [];
    let pointer = { mix_id: newStyle, revision: 3 };
    let latest = mix;
    let invalid = false;
    globalThis.pipelineValidate = (id, source, InvalidMix) => {
      assert.equal(id, mix);
      assert.equal(source, "active");
      if (invalid) throw new InvalidMix("Invalid pinned slots");
    };
    const originalFrom = globalThis.pipelineAccess.admin.from;
    globalThis.pipelineAccess.admin.from = (table) => {
      if (table === "prompt_chain_mixes") return {
        ...originalFrom(table), overrideTypes: () => ({ data: { id: latest, version: 10 } }),
      };
      if (table !== "active_prompt_chain_mix") return originalFrom(table);
      let patch;
      const guards = {};
      return {
        update(value) { patch = value; return this; },
        eq(key, value) { guards[key] = value; return this; },
        select() { return this; },
        maybeSingle() {
          pointerUpdates.push({ patch, guards });
          if (guards.singleton !== true || guards.mix_id !== pointer.mix_id || guards.revision !== pointer.revision) {
            return { data: null, error: null };
          }
          pointer = patch;
          return { data: pointer, error: null };
        },
      };
    };
    await assert.rejects(actions.activateMix(form({ ...activation, confirm: "no" })), { message: "/itinerary-mix?result=activation-invalid" });
    await assert.rejects(actions.activateMix(form({ ...activation, expected: mix })), { message: "/itinerary-mix?result=already-active" });
    invalid = true;
    await assert.rejects(actions.activateMix(form(activation)), { message: "/itinerary-mix?result=activation-invalid" });
    invalid = false;
    latest = style;
    await assert.rejects(actions.activateMix(form(activation)), { message: "/itinerary-mix?result=activation-stale" });
    assert.equal(pointerUpdates.length, 0);
    latest = mix;
    await assert.rejects(actions.activateMix(form({ ...activation, revision: "2" })), { message: "/itinerary-mix?result=activation-stale" });
    assert.deepEqual(pointer, { mix_id: newStyle, revision: 3 });
    await assert.rejects(actions.activateMix(form(activation)), { message: "/itinerary-mix?result=activated" });
    assert.deepEqual(pointerUpdates.at(-1), { patch: { mix_id: mix, revision: 4 },
      guards: { singleton: true, mix_id: newStyle, revision: 3 } });
    assert.deepEqual(pointer, { mix_id: mix, revision: 4 });

  } finally {
    delete globalThis.pipelineAccess;
    delete globalThis.pipelineValidate;
  }
});
