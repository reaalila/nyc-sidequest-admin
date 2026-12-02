"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getSuperAdminApiAccess } from "@/lib/admin-access";
import { dictionaryPath, mutateDictionary, parseDictionaryMutation, type DictionaryKind } from "@/lib/dictionary";

async function saveDictionaryEntry(kind: DictionaryKind, form: FormData) {
  const access = await getSuperAdminApiAccess();
  if (!access.authorized) redirect(access.response.status === 401 ? "/login" : "/login?error=unauthorized");

  const path = dictionaryPath(kind);
  const mutation = parseDictionaryMutation(kind, form);
  const result = mutation ? await mutateDictionary(access.admin, kind, mutation) : "invalid";
  revalidatePath(path);
  if (kind === "term_types" && (result === "saved" || result === "deleted")) revalidatePath("/terms");
  const params = new URLSearchParams({ result });
  if (result === "saved" || result === "deleted") params.set("notice", crypto.randomUUID());
  redirect(`${path}?${params}`);
}

export async function saveTerm(form: FormData) {
  await saveDictionaryEntry("terms", form);
}

export async function saveTermType(form: FormData) {
  await saveDictionaryEntry("term_types", form);
}
