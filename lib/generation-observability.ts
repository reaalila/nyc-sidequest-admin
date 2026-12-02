import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

type Fields = Record<string, unknown>;
type EventTable =
  | "generation_requests"
  | "prompt_chain_runs"
  | "prompt_chain_step_runs"
  | "llm_responses";
type Event = { table: EventTable; id: string; startedAtMs: number; startedAtMonotonic: number };
type DatabaseResult<T> = { data: T | null; error: { code?: string } | null };
type Workflow = {
  mixId: string;
  position: number;
  chainId: string;
  steps: { generate: string; validate: string; format: string };
} & (
  | { version: 1; reviewStep: null }
  | { version: 2; reviewStep: string }
);
type WorkflowSelection = {
  mixId: string;
  workflow: Workflow | null;
  rejectFallback?: boolean;
};
type MixSlot = {
  position: number;
  chain_id: string;
  prompt_chains: { slug: string; version: number };
};

export const OBSERVABILITY_HEADER = "X-SideQuest-Observability";

export class GenerationObservability {
  incomplete = false;
  private openEvents = new Set<Event>();
  private admin: SupabaseClient;

  constructor(admin: SupabaseClient) {
    this.admin = admin;
  }

  private report(operation: string, code?: string) {
    this.incomplete = true;
    // PostgREST errors can contain payloads, including complete prompts.
    console.error("SideQuest observability incomplete", { operation, code });
  }

  private async record<T>(
    operation: string,
    query: () => PromiseLike<DatabaseResult<T>>
  ): Promise<T | null> {
    try {
      const { data, error } = await query();
      if (error || data === null) {
        this.report(operation, error?.code);
        return null;
      }
      return data;
    } catch {
      this.report(operation);
      return null;
    }
  }

  async loadWorkflow(model: string, pinnedMixId?: string): Promise<WorkflowSelection | null> {
    const active = pinnedMixId ? { mix_id: pinnedMixId } : await this.record("read active mix", () =>
      this.admin.from("active_prompt_chain_mix")
        .select("mix_id").eq("singleton", true).abortSignal(AbortSignal.timeout(2500)).single()
        .overrideTypes<{ mix_id: string }, { merge: false }>()
    );
    if (!active) return null;

    const slots = await this.record("read mix slots", () =>
      this.admin.from("prompt_chain_mix_slots")
        .select("position, chain_id, prompt_chains!inner(slug, version)")
        .eq("mix_id", active.mix_id).order("position").limit(2)
        .abortSignal(AbortSignal.timeout(2500))
        .overrideTypes<MixSlot[], { merge: false }>()
    );
    const slot = slots?.[0];
    if (!slots) return { mixId: active.mix_id, workflow: null };
    const version = slot?.prompt_chains?.version;
    if (!slot || slots.length !== 1 || slot.position !== 1 ||
        slot.prompt_chains?.slug !== "sidequest-itinerary" || (version !== 1 && version !== 2)) {
      this.report("active mix is outside the supported single-itinerary workflow");
      return { mixId: active.mix_id, workflow: null, rejectFallback: true };
    }

    const unavailable = { mixId: active.mix_id, workflow: null, rejectFallback: version === 2 };
    const steps = await this.record("read chain steps", () =>
      this.admin.from("prompt_chain_steps")
        .select("id, position, kind, provider_key, model_identifier")
        .eq("chain_id", slot.chain_id).order("position").limit(5)
        .abortSignal(AbortSignal.timeout(2500))
    );
    if (!steps) return unavailable;
    const expectedKinds = version === 1 ? ["llm", "code", "code"] : ["llm", "llm", "code", "code"];
    if (steps.length !== expectedKinds.length || steps.some((step, index) =>
      step.position !== index + 1 || step.kind !== expectedKinds[index] ||
      (step.kind === "llm" && (step.provider_key !== "google" || step.model_identifier !== model))
    )) {
      this.report("active chain steps or model do not match the Gemini workflow");
      return unavailable;
    }

    const validationIndex = version === 1 ? 1 : 2;
    return {
      mixId: active.mix_id,
      workflow: {
        mixId: active.mix_id,
        position: slot.position,
        chainId: slot.chain_id,
        steps: { generate: steps[0].id, validate: steps[validationIndex].id, format: steps[validationIndex + 1].id },
        ...(version === 1 ? { version, reviewStep: null } : { version, reviewStep: steps[1].id }),
      },
    };
  }

  async start(table: EventTable, fields: Fields): Promise<Event | null> {
    // Keep the start and finish on one clock. The database clock can be ahead
    // of the app clock, especially for fast local steps such as formatting.
    const startedAtMs = Date.now();
    const startedAtMonotonic = performance.now();
    const row = await this.record(`start ${table}`, () =>
      this.admin.from(table).insert({ ...fields, started_at: new Date(startedAtMs).toISOString() }).select("id")
        .abortSignal(AbortSignal.timeout(2500)).single()
        .overrideTypes<{ id: string }, { merge: false }>()
    );
    if (!row) return null;
    const event = { table, id: row.id, startedAtMs, startedAtMonotonic };
    this.openEvents.add(event);
    return event;
  }

  async finish(event: Event | null | undefined, status: string, fields: Fields = {}) {
    if (!event) return false;
    this.openEvents.delete(event);
    const elapsedMs = Math.floor(performance.now() - event.startedAtMonotonic);
    const finishedAt = new Date(event.startedAtMs + elapsedMs).toISOString();
    const row = await this.record(`finish ${event.table}`, () =>
      this.admin.from(event.table)
        .update({ ...fields, status, finished_at: finishedAt })
        .eq("id", event.id).eq("status", "running").select("id")
        .abortSignal(AbortSignal.timeout(2500)).single()
    );
    return row !== null;
  }

  async failOpen(error: { error_code: string; error_message: string }) {
    for (const event of Array.from(this.openEvents).reverse()) {
      await this.finish(event, event.table === "llm_responses" ? "interrupted" : "failed", error);
    }
  }

  async saveOutput(fields: Fields): Promise<string | null> {
    const row = await this.record("insert generated output", () =>
      this.admin.from("generated_outputs").insert(fields).select("id")
        .abortSignal(AbortSignal.timeout(2500)).single()
        .overrideTypes<{ id: string }, { merge: false }>()
    );
    return row?.id ?? null;
  }

  async linkOutput(outputId: string, sidequestId: string, userId: string, userRequest: string) {
    const output = await this.record("verify draft output ownership", () =>
      this.admin.from("generated_outputs")
        .select("id, prompt_chain_runs!inner(generation_requests!inner(requester_id, user_request))")
        .eq("id", outputId).is("sidequest_id", null)
        .eq("prompt_chain_runs.generation_requests.requester_id", userId)
        .eq("prompt_chain_runs.generation_requests.user_request", userRequest)
        .or("request_constraints->>mode.is.null,request_constraints->>mode.neq.admin_active_mix", {
          referencedTable: "prompt_chain_runs.generation_requests",
        })
        .abortSignal(AbortSignal.timeout(2500)).single()
    );
    if (!output) return false;

    const linked = await this.record("link saved SideQuest", () =>
      this.admin.from("generated_outputs").update({ sidequest_id: sidequestId })
        .eq("id", outputId).is("sidequest_id", null).select("id")
        .abortSignal(AbortSignal.timeout(2500)).single()
    );
    return linked !== null;
  }
}
