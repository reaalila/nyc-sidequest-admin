"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getSuperAdminApiAccess } from "@/lib/admin-access";
import { EXAMPLES, exampleListHref, mutateExample, parseExampleFilters, parseExampleMutation } from "@/lib/sidequest-examples";

export async function saveExample(form: FormData) {
  const access = await getSuperAdminApiAccess();
  if (!access.authorized) redirect(access.response.status === 401 ? "/login" : "/login?error=unauthorized");
  const mutation = parseExampleMutation(form);
  const result = mutation ? await mutateExample(access.admin, mutation) : "invalid";
  const filters = parseExampleFilters({ q: form.get("q"), style: form.get("filterStyle"), page: form.get("page") });
  const success = result === "saved" || result === "deleted";
  if (success) revalidatePath(EXAMPLES);
  const page = success && mutation?.operation === "create" ? 1 : filters.page;
  redirect(exampleListHref(filters, page, {
    ...(!success ? { result } : {}), ...(mutation?.operation === "update" ? { expanded: mutation.id } : {}),
  }));
}
