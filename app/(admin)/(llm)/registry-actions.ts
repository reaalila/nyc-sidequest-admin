"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSuperAdminApiAccess } from "@/lib/admin-access";
import { applyProtectedModelMutation, applyProviderMutation, parseRegistryMutation, type RegistryKind } from "@/lib/llm-registry";

async function mutate(kind: RegistryKind, form: FormData) {
  const access = await getSuperAdminApiAccess();
  if (!access.authorized) redirect(access.response.status === 401 ? "/login" : "/login?error=unauthorized");
  const path = `/llm-${kind}`;
  const mutation = parseRegistryMutation(kind, form, access.userId);
  if (!mutation) redirect(`${path}?result=invalid`);

  const result = kind === "models"
    ? await applyProtectedModelMutation(access.admin, mutation)
    : await applyProviderMutation(access.admin, mutation);
  revalidatePath(path);
  const params = new URLSearchParams({ result });
  if (result !== "saved" && result !== "deleted") {
    if (mutation.operation === "create") params.set("edit", "new");
    else if (result !== "missing") params.set("edit", mutation.id);
  }
  redirect(`${path}?${params}`);
}

export async function saveProvider(form: FormData) {
  await mutate("providers", form);
}

export async function saveModel(form: FormData) {
  await mutate("models", form);
}
