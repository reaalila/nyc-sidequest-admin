"use server";

import { MAX_ITINERARY_COUNT } from "@/lib/itinerary-mix-limits.mjs";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getSuperAdminApiAccess } from "@/lib/admin-access";
import { InvalidItineraryMix, loadConfiguredItineraryMix } from "@/lib/configured-itinerary";
import { getDraftMix, getStoredStyleSlug, MIX, STYLES, parseMixMutation, parseStyleMutation, pipelineMutationResult, pipelineUuid, styleNameExists } from "@/lib/itinerary-pipeline";

export async function saveStyle(form: FormData) {
  const access = await getSuperAdminApiAccess();
  if (!access.authorized) redirect(access.response.status === 401 ? "/login" : "/login?error=unauthorized");
  const mutation = parseStyleMutation(form);
  const operation = form.get("operation");
  const rawTarget = form.get("target");
  const errorPath = form.get("source") === "steps" && typeof rawTarget === "string" && pipelineUuid.test(rawTarget)
    ? `${STYLES}/${rawTarget}` : STYLES;
  const adding = operation === "create" || operation === "duplicate";
  if (!mutation) {
    const slug = form.get("slug");
    const slugInvalid = adding && (typeof slug !== "string" || slug.length > 80 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug));
    redirect(`${errorPath}?result=${slugInvalid ? "invalid-style-slug" : "invalid"}`);
  }
  const editing = mutation.operation === "update";
  const editPath = editing && mutation.target ? `${STYLES}?action=update&style=${mutation.target}&` : `${errorPath}?`;
  if ((adding || editing) && mutation.payload.name) {
    const duplicateName = await styleNameExists(access.admin, mutation.payload.name, editing ? mutation.target ?? undefined : undefined)
      .catch(() => undefined);
    if (duplicateName === undefined) redirect(`${errorPath}?result=failed`);
    if (duplicateName) redirect(`${editPath}result=duplicate-style-name`);
  }
  let payload: Record<string, string | undefined> = mutation.payload;
  if (editing && mutation.target) {
    const slug = await getStoredStyleSlug(access.admin, mutation.target).catch(() => null);
    if (!slug) redirect(`${editPath}result=${slug === null ? "failed" : "stale"}`);
    payload = { ...payload, slug };
  }
  const { data, error } = mutation.operation === "archive"
    ? await access.admin.rpc("archive_itinerary_style_if_unused_in_active_mix", { target: mutation.target })
    : await access.admin.rpc("manage_itinerary_style", { ...mutation, payload });
  const result = adding && error?.code === "23505" ? "duplicate-style-slug"
    : mutation.operation === "archive"
      ? !error ? "archived" : error.code === "PGRST202" ? "archive-unavailable" : error.code === "23503" ? "archive-in-use" : "archive-failed"
      : pipelineMutationResult(error);
  if (mutation.operation === "archive" && error && mutation.target) {
    redirect(`${STYLES}?action=archive&style=${mutation.target}&result=${result}`);
  }
  revalidatePath(STYLES);
  revalidatePath(MIX);
  const stayOnSteps = form.get("source") === "steps" && mutation.target && mutation.operation !== "archive";
  const path = stayOnSteps ? `${STYLES}/${!error && mutation.operation === "duplicate" ? data : mutation.target}` : STYLES;
  redirect(`${path}?result=${result}`);
}

export async function saveMix(form: FormData) {
  const access = await getSuperAdminApiAccess();
  if (!access.authorized) redirect(access.response.status === 401 ? "/login" : "/login?error=unauthorized");
  const mutation = parseMixMutation(form);
  if (!mutation) {
    const count = form.get("count");
    const exceedsLimit = typeof count === "string" && /^\d+$/.test(count) && Number(count) > MAX_ITINERARY_COUNT;
    redirect(`${MIX}?result=${exceedsLimit ? "candidate-limit" : "invalid"}`);
  }
  const { replacement, ...command } = mutation;
  let rpc = "manage_itinerary_mix";
  let args: typeof command & { replacement?: string } = command;
  if (command.operation !== "remove") {
    const mix = await getDraftMix(access.admin);
    if (mix?.id !== command.expected) redirect(`${MIX}?result=stale`);
    const entry = mix.entries.find(({ id }) => id === command.target);
    if (command.operation === "update" && !entry) redirect(`${MIX}?result=stale`);
    const otherEntries = mix.entries.filter(({ id }) => command.operation === "add" || id !== entry?.id);
    if (otherEntries.some(({ style_id }) => style_id === (replacement ?? (command.operation === "add" ? command.target : entry?.style_id)))) {
      redirect(`${MIX}?result=duplicate`);
    }
    if (otherEntries.reduce((total, row) => total + row.itinerary_count, command.requested_count ?? 0) > MAX_ITINERARY_COUNT) {
      redirect(`${MIX}?result=candidate-limit`);
    }
    if (replacement && replacement !== entry?.style_id) {
      rpc = "replace_itinerary_mix_style";
      args = { ...command, replacement };
    }
  }
  const { error } = await access.admin.rpc(rpc, args);
  if (rpc === "replace_itinerary_mix_style" && error?.code === "PGRST202") redirect(`${MIX}?result=replacement-unavailable`);
  if (error?.code === "22023") redirect(`${MIX}?result=candidate-limit`);
  revalidatePath(MIX);
  redirect(`${MIX}?result=${pipelineMutationResult(error)}`);
}

export async function activateMix(form: FormData) {
  const access = await getSuperAdminApiAccess();
  if (!access.authorized) redirect(access.response.status === 401 ? "/login" : "/login?error=unauthorized");

  const draftId = form.get("draft");
  const expected = form.get("expected");
  const rawRevision = form.get("revision");
  const revision = typeof rawRevision === "string" && /^\d+$/.test(rawRevision) ? Number(rawRevision) : NaN;
  if (form.get("confirm") !== "yes" ||
      typeof draftId !== "string" || !pipelineUuid.test(draftId) ||
      typeof expected !== "string" || !pipelineUuid.test(expected) ||
      !Number.isSafeInteger(revision) || revision < 1 || revision >= Number.MAX_SAFE_INTEGER) {
    redirect(`${MIX}?result=activation-invalid`);
  }
  if (draftId === expected) redirect(`${MIX}?result=already-active`);

  try {
    await loadConfiguredItineraryMix(access.admin, draftId, "active");
  } catch (error) {
    redirect(`${MIX}?result=${error instanceof InvalidItineraryMix ? "activation-invalid" : "activation-failed"}`);
  }
  const draft = await getDraftMix(access.admin).catch(() => undefined);
  if (draft === undefined) redirect(`${MIX}?result=activation-failed`);
  if (draft?.id !== draftId) redirect(`${MIX}?result=activation-stale`);

  // The existing singleton and column grants support one atomic compare-and-set.
  const { data, error } = await access.admin.from("active_prompt_chain_mix")
    .update({ mix_id: draftId, revision: revision + 1 })
    .eq("singleton", true).eq("mix_id", expected).eq("revision", revision)
    .select("mix_id").maybeSingle();
  if (error?.code === "22023" || error?.code === "23503") redirect(`${MIX}?result=activation-invalid`);
  if (error) redirect(`${MIX}?result=activation-failed`);
  if (data?.mix_id !== draftId) redirect(`${MIX}?result=activation-stale`);

  revalidatePath(MIX);
  redirect(`${MIX}?result=activated`);
}
