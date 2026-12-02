import { formatDateTimeParts } from "@/lib/admin-dates";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSuperAdmin } from "@/lib/admin-access";
import { getModelUsage, isProviderInUse, listRegistry, providerColumns, registryPageSize, registryUuid, type Provider, type RegistryKind } from "@/lib/llm-registry";
import { saveModel, saveProvider } from "./registry-actions";
import { RegistrySuccessNotice } from "./registry-success-notice";
import { RegistryNameLink } from "./registry-name-link";
import { RegistryForm } from "./registry-form";
import { EmptyTrace, ManagementFrame, managementButton, TraceHeading, traceIdLink, TracePagination, TraceTable } from "./llm-ui";

const providerHeadings = ["ID", "CREATED DATE/TIME", "NAME", "CREATED BY USER ID", "MODIFIED BY USER ID", "MODIFIED DATE/TIME"];
const modelHeadings = [
  "ID", "CREATED DATE/TIME", "NAME", "LLM PROVIDER ID", "PROVIDER MODEL ID", "IS TEMPERATURE SUPPORTED",
  "CREATED BY USER ID", "MODIFIED BY USER ID", "MODIFIED DATE/TIME",
];
const messages = new Map([
  ["invalid", "Check the submitted fields and try again."],
  ["provider-key-unavailable", "Provider key changes require the provider-key migration."],
  ["provider-key-in-use", "The current or requested provider key is referenced by existing records and cannot be changed."],
  ["duplicate", "That provider key or provider model ID is already registered."],
  ["in-use", "This entry is in use. You can edit its display name, but its registered identity cannot change and it cannot be deleted."],
  ["temperature-in-use", "Temperature support cannot change because a prompt-chain step has a configured temperature."],
  ["usage-unavailable", "Unable to verify model usage. Try again before saving or deleting this model."],
  ["reference", "The selected provider or administrator is no longer available."],
  ["failed", "Unable to save the registry change."],
  ["missing", "That registry entry no longer exists."],
  ["pending", "The registry migration has not been applied."],
  ["saved", "Registry entry saved."], ["deleted", "Registry entry deleted."],
]);

function RegistryTime({ value }: { value: string | null }) {
  const parts = formatDateTimeParts(value);
  if (!parts || !value) return "—";
  return <time dateTime={value} className="block whitespace-nowrap tabular-nums">
    <span className="block">{parts.date}</span>
    <span className="block text-[11px] text-[#81766D]">{parts.time}</span>
  </time>;
}

function Identifier({ id }: { id: string | null }) {
  if (!id) return "—";
  return <span className="select-text font-mono text-[11px] leading-tight [overflow-wrap:anywhere]">{id}</span>;
}

export async function RegistryPage({ kind, query }: { kind: RegistryKind; query: Record<string, string | string[] | undefined> }) {
  const admin = await requireSuperAdmin();
  const path = `/llm-${kind}`;
  const isModel = kind === "models";
  const page = typeof query.page === "string" && /^\d{1,7}$/.test(query.page) ? Math.max(1, Number(query.page)) : 1;
  const href = (target: number, extras: Record<string, string> = {}) => {
    const params = new URLSearchParams({ ...(target > 1 ? { page: String(target) } : {}), ...extras });
    return params.size ? `${path}?${params}` : path;
  };
  const { pending, rows, count, outOfRange } = await listRegistry(admin, kind, page, "");
  if (outOfRange) redirect(href(1));
  const editId = typeof query.edit === "string" ? query.edit : "";
  let selected = rows.find((row) => row.id === editId);
  if (!pending && !selected && registryUuid.test(editId)) {
    const lookup = await listRegistry(admin, kind, 1, editId);
    selected = lookup.rows[0];
  }
  let providers: Provider[] = [];
  if (!pending && isModel && (selected || query.edit === "new")) {
    const { data, error } = await admin.from("llm_providers").select(providerColumns).order("name").order("id")
      .overrideTypes<Provider[], { merge: false }>();
    if (error || !data) throw new Error("Unable to load model provider choices.");
    providers = data;
  }
  let modelUsage;
  if (selected && "provider_id" in selected) {
    const provider = providers.find(({ id }) => id === selected.provider_id);
    try {
      if (!provider) throw new Error("Missing registered provider.");
      modelUsage = await getModelUsage(admin, selected, provider.provider_key);
    } catch {
      modelUsage = { inUse: true, temperatureLocked: true, unavailable: true };
    }
  }
  let providerDeleteBlock;
  if (selected && "provider_key" in selected) {
    try {
      if (await isProviderInUse(admin, selected)) {
        providerDeleteBlock = "This provider cannot be deleted because it is referenced by registered models or generation records.";
      }
    } catch {
      providerDeleteBlock = "Unable to verify provider usage. Try again before deleting this provider.";
    }
  }
  const message = typeof query.result === "string" ? messages.get(query.result) : undefined;

  const success = (query.result === "saved" || query.result === "deleted") ? query.result : null;
  const editorOpen = !pending && (Boolean(selected) || query.edit === "new");

  return <ManagementFrame>
    <TraceHeading title={isModel ? "LLM Models" : "LLM Providers"} action={!pending && <Link id="registry-add" scroll={false} className={managementButton} href={href(page, { edit: "new" })}>Add {isModel ? "model" : "provider"}</Link>}>
      {isModel ? "All registered models in the system." : "All registered providers in the system."}
    </TraceHeading>
    {pending ? <EmptyTrace>The LLM registry requires the Week 8 registry migration.</EmptyTrace> : <>
      {message && !editorOpen && (success
        ? <RegistrySuccessNotice key={success} result={success} message={message} />
        : <p role="status" className="mb-4 rounded-xl border border-[#E6D9C9] bg-[#FFFCF7] px-3 py-2 text-sm">{message}</p>)}
      {editorOpen && <RegistryForm key={selected?.id ?? "new"} kind={kind} selected={selected} providers={providers} modelUsage={modelUsage} providerDeleteBlock={providerDeleteBlock}
        action={isModel ? saveModel : saveProvider} cancelHref={href(page)} triggerId={selected ? `registry-edit-${selected.id}` : "registry-add"}
        errorMessage={query.result !== "saved" && query.result !== "deleted" ? message : undefined} />}
      <TraceTable scroll label={isModel ? "LLM models" : "LLM providers"} headings={isModel ? modelHeadings : providerHeadings}
        tableClassName={`table-fixed [&_th]:px-2! [&_th]:text-[11px] [&_td]:px-2! [&_time]:whitespace-normal ${isModel ? "min-w-[44rem] [&_th:nth-child(3)]:w-[14%] [&_th:nth-child(5)]:w-[14%]" : "min-w-[34rem] [&_th:nth-child(3)]:w-[18%]"} [&_td]:relative`}>
        {rows.length ? rows.map((record) => {
          const editHref = href(page, { edit: record.id });
          const triggerId = `registry-edit-${record.id}`;
          return <tr key={record.id}>
            <td><Link id={triggerId} scroll={false} className={traceIdLink} href={editHref} aria-label={`Edit ${record.name}, ID ${record.id}`}><Identifier id={record.id} /></Link></td>
            <td><RegistryTime value={record.created_at} /></td>
            <td className="[overflow-wrap:anywhere]"><RegistryNameLink id={`${triggerId}-name`} href={editHref}>{record.name}</RegistryNameLink></td>
            {"provider_id" in record && <>
              <td><Identifier id={record.provider_id} /></td><td className="[overflow-wrap:anywhere]">{record.provider_model_id}</td>
              <td>{record.supports_temperature == null ? "—" : record.supports_temperature ? "Yes" : "No"}</td>
            </>}
            <td><Identifier id={record.created_by} /></td><td><Identifier id={record.modified_by} /></td><td><RegistryTime value={record.modified_at} /></td>
          </tr>;
        }) : <tr><td colSpan={isModel ? 9 : 6}>No matching entries.</td></tr>}
      </TraceTable>
      <TracePagination count={count} page={page} pageSize={registryPageSize} size={rows.length} href={href} />
    </>}
  </ManagementFrame>;
}
