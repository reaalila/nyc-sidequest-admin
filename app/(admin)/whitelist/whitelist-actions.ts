"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSuperAdminApiAccess } from "@/lib/admin-access";
import { mutateWhitelist, parseWhitelistMutation, whitelist, type WhitelistKind } from "@/lib/signup-whitelist";

async function changeEntry(kind: WhitelistKind, form: FormData) {
  const access = await getSuperAdminApiAccess();
  if (!access.authorized) redirect(access.response.status === 401 ? "/login" : "/login?error=unauthorized");
  const mutation = parseWhitelistMutation(kind, form);
  const result = mutation ? await mutateWhitelist(access.admin, kind, mutation) : "invalid";
  const { path } = whitelist[kind];
  revalidatePath(path);
  const params = new URLSearchParams({ result });
  if (result === "saved" || result === "deleted") {
    params.set("notice", crypto.randomUUID());
  }
  redirect(`${path}?${params}`);
}

export async function saveDomain(form: FormData) {
  await changeEntry("domains", form);
}

export async function saveEmailAddress(form: FormData) {
  await changeEntry("addresses", form);
}
