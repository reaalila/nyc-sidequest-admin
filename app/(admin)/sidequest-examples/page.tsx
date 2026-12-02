import Link from "next/link";
import { ChevronDown, Pencil, Plus, Trash2 } from "lucide-react";
import { redirect } from "next/navigation";
import { requireSuperAdmin } from "@/lib/admin-access";
import { listPipelineStyles } from "@/lib/itinerary-pipeline";
import { EXAMPLES, EXAMPLES_PAGE_SIZE, exampleListHref, listSidequestExamples, parseExampleFilters } from "@/lib/sidequest-examples";
import { EmptyTrace, ManagementFrame, managementButton, secondaryButton, TraceHeading } from "../(llm)/llm-ui";
import { PipelineDialog } from "../(pipeline)/pipeline-dialog";
import { EditorActions, field, TextField } from "../(pipeline)/pipeline-ui";
import { saveExample } from "./example-actions";
import { ExampleFilters } from "./example-filters";

const messages = new Map([
  ["invalid", "Enter a request, title, itinerary, and explanation within the character limits."],
  ["missing-style", "The selected style no longer exists."], ["missing", "That example no longer exists."],
  ["failed", "Unable to save the Sidequest example."],
]);

export default async function SidequestExamplesPage({ searchParams }: PageProps<"/sidequest-examples">) {
  const admin = await requireSuperAdmin();
  const query = await searchParams;
  const filters = parseExampleFilters(query);
  const { q, style, page } = filters;
  const href = (target = page, extra: Record<string, string> = {}) => exampleListHref(filters, target, extra);
  const [{ rows, count, pending, outOfRange }, styles] = await Promise.all([
    listSidequestExamples(admin, filters), listPipelineStyles(admin),
  ]);
  const totalPages = Math.max(1, Math.ceil(count / EXAMPLES_PAGE_SIZE));
  if (outOfRange) redirect(href(totalPages, typeof query.result === "string" ? { result: query.result } : {}));
  const creating = query.edit === "new";
  const editing = rows.find(({ id }) => id === query.edit);
  const deleting = rows.find(({ id }) => id === query.delete);
  const modalOpen = !pending && (creating || editing || deleting);
  const expanded = (deleting ?? editing)?.id ?? query.expanded;
  const closeHref = href(page, typeof expanded === "string" && rows.some(({ id }) => id === expanded) ? { expanded } : {});
  const options = styles ?? [];
  const message = typeof query.result === "string" ? messages.get(query.result) : undefined;

  return <ManagementFrame>
    <div className="mb-6 grid items-center gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,25rem)] [&_header]:mb-0">
      <TraceHeading title="Sidequest Examples">Curated examples used for prompts and quality checks.</TraceHeading>
      {!pending && <div className="min-w-0 space-y-2">
        <ExampleFilters path={EXAMPLES} q={q} style={style} options={options.map(({ id, name }) => ({ id, name }))} />
        <Link id="example-add" className={managementButton} scroll={false} href={href(page, { edit: "new" })}><Plus size={14} aria-hidden />Add Sidequest Example</Link>
      </div>}
    </div>
    {pending ? <EmptyTrace>The Sidequest Examples migration is pending.</EmptyTrace> : <>
      {message && <p role="status" className="mb-3 rounded-xl border border-[#E6D9C9] bg-[#FFFCF7] px-3 py-2 text-sm">{message}</p>}
      {rows.length ? <ul key={page} className="space-y-2.5">
        {rows.map((example) => <li key={example.id}>
          <details open={example.id === expanded || undefined} className="group rounded-xl border border-[#E6D9C9] bg-[#FFFBF5]">
            <summary className="relative flex min-h-16 cursor-pointer list-none items-center gap-3 rounded-xl px-4 py-2.5 text-sm sm:px-5 md:min-h-20 hover:bg-[#FAF2E8] focus-visible:outline-2 focus-visible:outline-[#93533E]">
              <span className="min-w-6 shrink-0 text-xs font-medium tabular-nums text-[#81766D]">{String(example.display_id).padStart(2, "0")}</span><span className="min-w-0 flex-1 font-semibold text-[#26211E] [overflow-wrap:anywhere]">{example.title}</span>
              <span className="min-w-[5rem] shrink-0 rounded-lg border border-[#DED2C5] bg-[#F8F0E5] px-2.5 py-1.5 text-center text-xs font-semibold text-[#352D28] transition-colors group-hover:bg-[#F3E7D7]">
                <span className="group-open:hidden">Expand</span><span className="hidden group-open:inline">Collapse</span>
              </span>
            </summary>
            <div className="space-y-3 border-t border-[#E6D9C9] px-4 py-4 text-[13px] leading-relaxed sm:px-5 [overflow-wrap:anywhere]">
              <dl className="space-y-3">
                {[
                  ["Request", example.request_text], ["Itinerary Style", example.style?.name ?? "—"],
                  ["Title", example.title], ["Itinerary", example.itinerary], ["Explanation", example.quality_notes],
                ].map(([label, value]) => <div key={label}>
                  <dt className="font-bold">{label}</dt><dd className="mt-0.5 whitespace-pre-wrap">{value}</dd>
                </div>)}
              </dl>
              <div className="flex flex-wrap justify-end gap-2">
                <Link scroll={false} id={`example-edit-${example.id}`} className={managementButton} href={href(page, { edit: example.id })}><Pencil size={14} aria-hidden />Edit</Link>
                <Link scroll={false} id={`example-delete-${example.id}`} className={`${secondaryButton} gap-2 border-[#D9B3AA] text-[#853F32] hover:bg-[#FBEEE9]`} href={href(page, { delete: example.id })}><Trash2 size={14} aria-hidden />Delete</Link>
              </div>
            </div>
          </details>
        </li>)}
      </ul> : <EmptyTrace>{q || style ? "No examples match these filters." : "No Sidequest examples yet."}</EmptyTrace>}
      <nav aria-label="Example pages" className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[#70665E]">{count.toLocaleString("en-US")} Total Sidequest {count === 1 ? "Example" : "Examples"}</p>
        {totalPages > 1 && <div className="flex flex-wrap items-center gap-2">
          {page > 1
            ? <Link prefetch={false} className={secondaryButton} href={href(page - 1)}>Previous</Link>
            : <button type="button" disabled className={`${secondaryButton} opacity-50`}>Previous</button>}
          <span aria-current="page" className="text-xs font-medium tabular-nums text-[#70665E]">Page {page} of {totalPages}</span>
          {page < totalPages
            ? <Link prefetch={false} className={secondaryButton} href={href(page + 1)}>Next</Link>
            : <button type="button" disabled className={`${secondaryButton} opacity-50`}>Next</button>}
        </div>}
      </nav>
      {modalOpen && <PipelineDialog title={deleting ? "Delete Sidequest Example" : editing ? "Edit Sidequest Example" : "Add Sidequest Example"}
        closeHref={closeHref} triggerId={deleting ? `example-delete-${deleting.id}` : editing ? `example-edit-${editing.id}` : "example-add"}>
        <form action={saveExample} className="space-y-3">
          <input type="hidden" name="operation" value={deleting ? "delete" : editing ? "update" : "create"} />
          {(deleting || editing) && <input type="hidden" name="id" value={(deleting ?? editing)?.id} />}
          <input type="hidden" name="q" value={q} />
          <input type="hidden" name="filterStyle" value={style} />
          <input type="hidden" name="page" value={page} />
          {deleting ? <>
            <input type="hidden" name="confirm" value="yes" />
            <p className="text-sm">Delete <strong>{deleting.title}</strong> from the example library?</p>
          </> : <>
            <TextField label="Request"><textarea name="request" className={field} rows={4} maxLength={6000}
              defaultValue={editing?.request_text} placeholder="Describe the user's itinerary request..." required /></TextField>
            <TextField label="Itinerary Style">
              <div className="relative mt-1">
                <select name="style" className={`${field} mt-0! appearance-none pr-10`} defaultValue={editing?.style_id ?? ""}>
                  <option value="">No style</option>
                  {editing?.style_id && !options.some(({ id }) => id === editing.style_id) &&
                    <option value={editing.style_id}>{editing.style?.name ?? "Saved style"}</option>}
                  {options.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                </select>
                <ChevronDown aria-hidden size={16} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[#81766D]" />
              </div>
            </TextField>
            <TextField label="Title"><input name="title" className={field} maxLength={160} defaultValue={editing?.title} required /></TextField>
            <TextField label="Itinerary"><textarea name="itinerary" className={field} rows={6} maxLength={12000}
              defaultValue={editing?.itinerary} placeholder="Describe the stops, activities, and estimated times or costs." required /></TextField>
            <TextField label="Explanation"><textarea name="quality" className={field} rows={3} maxLength={4000}
              defaultValue={editing?.quality_notes} placeholder="Why is this a good example?" required /></TextField>
          </>}
          <div className="sticky -bottom-5 -mx-5 -mb-5 bg-[#FFFCF7] px-5 pb-5">
            <EditorActions closeHref={closeHref} submit={deleting ? "Confirm delete" : editing ? "Save Changes" : "Add Example"} />
          </div>
        </form>
      </PipelineDialog>}
    </>}
  </ManagementFrame>;
}
