import Link from "next/link";
import { requireSuperAdmin } from "@/lib/admin-access";
import { listPipelineStyles, listReservedStyleSlugs, numberedStyles, STYLES } from "@/lib/itinerary-pipeline";
import { EmptyTrace, ManagementFrame, managementButton, TraceHeading, traceLink, TraceTable } from "../../(llm)/llm-ui";
import { saveStyle } from "../pipeline-actions";
import { PipelineDialog } from "../pipeline-dialog";
import { EditorActions, PipelineMessage } from "../pipeline-ui";
import { StyleFilter } from "./style-filter";
import { StyleForm } from "../style-form";

const styleAction = "rounded-sm font-medium text-[#98563F] underline-offset-4 hover:text-[#733F31] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93533E]";

export default async function ItineraryStylesPage({ searchParams }: PageProps<"/itinerary-styles">) {
  const admin = await requireSuperAdmin();
  const query = await searchParams;
  const styles = await listPipelineStyles(admin, "created_at");
  const options = numberedStyles(styles ?? []);
  const filter = styles?.find(({ id }) => id === query.filter)?.id ?? "";
  const matches = filter ? options.filter(({ style }) => style.id === filter) : options;
  const href = (extra: Record<string, string> = {}) => {
    const params = new URLSearchParams({ ...(filter ? { filter } : {}), ...extra });
    return params.size ? `${STYLES}?${params}` : STYLES;
  };
  const selected = styles?.find((style) => style.id === query.style);
  const creating = query.action === "create";
  const mode = query.action === "duplicate" || query.action === "update" || query.action === "archive" ? query.action : null;
  const reservedSlugs = styles && (creating || (selected && mode === "duplicate"))
    ? await listReservedStyleSlugs(admin) : [];
  const archiveError = mode === "archive" && selected
    ? query.result === "archive-in-use" ? `${selected.name} cannot be archived because it is used in the active itinerary mix.`
      : query.result === "archive-unavailable" ? "The updated archive function is unavailable. Try again after it has been installed."
      : query.result === "archive-failed" ? "The archive could not be completed. Refresh the styles list and try again." : null
    : null;
  const dialogTitle = creating ? "Add New Style" : mode === "duplicate" ? "Duplicate Style" : mode === "archive" ? "Archive Style" : "Edit Style";

  return <ManagementFrame>
    <TraceHeading title="Itinerary Styles">Organize itinerary style definitions and step sequences.</TraceHeading>
    {mode !== "update" && mode !== "archive" && <PipelineMessage result={query.result} />}
    {!styles ? <EmptyTrace>Itinerary Styles requires the pipeline migration. Apply the approved seed configuration to register styles.</EmptyTrace> : <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <StyleFilter path={STYLES} value={filter} options={(styles ?? []).map(({ id, name }) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, "en-US"))} />
        <Link id="style-create" href={href({ action: "create" })} scroll={false} className={managementButton}>Add New Style</Link>
      </div>
      {matches.length ? <TraceTable label="Itinerary Styles" headings={["ID", "STYLE NAME", "SLUG", "DESCRIPTION", "ACTIONS"]}
        tableClassName="min-w-[52rem] [&_th:last-child]:text-right [&_td]:py-2!">
        {matches.map(({ style, number }) => <tr key={style.id} className="lg:h-[74px]">
          <td className="whitespace-nowrap text-xs tabular-nums text-[#81766D]">
            <span title={`Display number ${number}. Record UUID: ${style.id}`}><span className="sr-only">Display number </span>{number}</span>
          </td>
          <td className="min-w-44 [overflow-wrap:anywhere]">
            <Link className={traceLink} scroll={false} id={`style-update-${style.id}`} href={href({ action: "update", style: style.id })}>{style.name}</Link>
          </td>
          <td className="min-w-32 max-w-44 font-mono text-xs text-[#68584D] [overflow-wrap:anywhere]">{style.slug}</td>
          <td className="w-full min-w-56 text-[#352D28] [overflow-wrap:anywhere]">{style.description}</td>
          <td><div className="flex items-center justify-end gap-4 whitespace-nowrap">
            <Link href={`${STYLES}/${style.id}`} className={styleAction}>Manage Steps</Link>
            <Link scroll={false} href={href({ action: "duplicate", style: style.id })} id={`style-duplicate-${style.id}`} className={styleAction}>Duplicate</Link>
          </div></td>
        </tr>)}
      </TraceTable> : <EmptyTrace>No itinerary styles are registered yet.</EmptyTrace>}
      {(creating || (selected && mode)) && <PipelineDialog title={dialogTitle} closeHref={href()}
        triggerId={creating ? "style-create" : `style-${mode === "archive" ? "update" : mode}-${selected?.id}`}>
        {mode === "archive" && selected ? <form action={saveStyle}>
          <input type="hidden" name="operation" value="archive" />
          <input type="hidden" name="target" value={selected.id} />
          <input type="hidden" name="confirm" value="yes" />
          {archiveError && <div role="alert" className="mb-3 rounded-lg border border-[#E8C6BB] bg-[#FBEEE9] p-3 text-sm text-[#803D2C]">
            <p className="font-semibold">Unable to archive style</p>
            <p className="mt-1">{archiveError}</p>
          </div>}
          <p className="text-sm">Archive this style? It will be removed from the active style list, but its historical records will be preserved.</p>
          <p className="mt-2 text-sm [overflow-wrap:anywhere]"><strong>{selected.name}</strong> · <code>{selected.slug}</code></p>
          <EditorActions closeHref={href()} submit="Archive Style" />
        </form> : <>
          {mode === "update" && <PipelineMessage result={query.result} />}
          <StyleForm reservedSlugs={reservedSlugs} style={selected} operation={mode === "duplicate" || mode === "update" ? mode : "create"}
            closeHref={href()} archiveHref={mode === "update" && selected ? href({ action: "archive", style: selected.id }) : undefined} />
        </>}
      </PipelineDialog>}
    </>}
  </ManagementFrame>;
}
