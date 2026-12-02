import Link from "next/link";
import { redirect } from "next/navigation";
import { Pencil, Trash2 } from "lucide-react";
import { requireSuperAdmin } from "@/lib/admin-access";
import { dictionaryPageSize, dictionaryPath, listDictionary, listTypeOptions, type DictionaryKind, type TermType } from "@/lib/dictionary";
import { RequestSearch } from "../generation-requests/request-search";
import { RequestTime } from "../generation-requests/request-ui";
import { EmptyTrace, ManagementFrame, managementButton, TraceHeading, TracePagination, TraceTable } from "../(llm)/llm-ui";
import { RegistrySuccessNotice } from "../(llm)/registry-success-notice";
import { DictionaryDialog } from "./dictionary-dialog";
import { saveTerm, saveTermType } from "./dictionary-actions";

const badge = "rounded-full bg-[#F3E7D7] px-1.5 py-0.5 text-[10px] font-medium leading-none text-[#68584D]";
const iconButton = "inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-[#DED2C5] bg-[#FFFCF7] text-[#352D28] transition-colors hover:border-[#C58469] focus-visible:outline-2 focus-visible:outline-[#93533E]";

function EntryActions({ entry, editHref, deleteHref }: { entry: TermType; editHref: string; deleteHref: string }) {
  return <div className="flex shrink-0 justify-end gap-1.5">
    <Link id={`dictionary-edit-${entry.id}`} href={editHref} scroll={false} aria-label={`Edit ${entry.name}`} title="Edit" className={iconButton}>
      <Pencil size={14} aria-hidden />
    </Link>
    <Link id={`dictionary-delete-${entry.id}`} href={deleteHref} scroll={false} aria-label={`Delete ${entry.name}`} title="Delete"
      className={`${iconButton} text-[#853F32] hover:bg-[#F8E8DC]`}>
      <Trash2 size={14} aria-hidden />
    </Link>
  </div>;
}
const messages = new Map([
  ["saved", "Entry saved."],
  ["deleted", "Entry deleted."],
  ["invalid", "Check the required fields and try again."],
  ["in-use", "This term type is used by existing terms. Assign those terms another type before deleting it."],
  ["missing-type", "That term type is no longer available. Select another type."],
  ["duplicate", "An entry with that name already exists in this category."],
  ["failed", "Unable to save the dictionary change."],
  ["missing", "That entry no longer exists."],
]);

export async function DictionaryPage({ kind, query }: { kind: DictionaryKind; query: Record<string, string | string[] | undefined> }) {
  const admin = await requireSuperAdmin();
  const path = dictionaryPath(kind);
  const isTerm = kind === "terms";
  const title = isTerm ? "Terms" : "Term Types";
  const q = typeof query.q === "string" ? query.q.trim().slice(0, 120) : "";
  const page = typeof query.page === "string" && /^\d{1,7}$/.test(query.page) ? Math.max(1, Number(query.page)) : 1;
  const href = (target = page, extra: Record<string, string> = {}) => {
    const params = new URLSearchParams({ ...(q ? { q } : {}), ...(target > 1 ? { page: String(target) } : {}), ...extra });
    return params.size ? `${path}?${params}` : path;
  };
  const { pending, rows, count, outOfRange } = await listDictionary(admin, kind, q, page);
  if (outOfRange) redirect(href(1));
  const creating = query.edit === "new";
  const editing = rows.find(({ id }) => id === query.edit);
  const deleting = rows.find(({ id }) => id === query.delete);
  const options = isTerm && !pending && !deleting && (creating || editing) ? await listTypeOptions(admin) : [];
  const message = typeof query.result === "string" ? messages.get(query.result) : undefined;

  const success = query.result === "saved" || query.result === "deleted" ? query.result : null;
  const notice = typeof query.notice === "string" ? query.notice : undefined;

  return <ManagementFrame>
    <TraceHeading title={title} action={!pending && <Link id="dictionary-add" className={managementButton} scroll={false} href={href(page, { edit: "new" })}>
      {isTerm ? "Add Term" : "Add Term Type"}
    </Link>}>
      {isTerm ? "Manage reusable vocabulary for Sidequest itinerary descriptions." : "Manage categories used to organize terms."}
    </TraceHeading>
    {pending ? <EmptyTrace>The dictionary requires the Week 8 Terms migration.</EmptyTrace> : <>
      <RequestSearch search={q} path={path} className="mb-5 flex max-w-lg"
        placeholder={isTerm ? "Search terms, definitions, or examples..." : "Search term types..."} />
      {message && (success
        ? <RegistrySuccessNotice key={notice ?? success} result={success} message={message} notice={notice} durationMs={3000} />
        : <p role="status" className="mb-4 rounded-xl border border-[#E6D9C9] bg-[#FFFCF7] px-3 py-2 text-sm">{message}</p>)}
      {rows.length > 0 && (isTerm ? <ul className="space-y-2">
        {rows.filter((entry) => "definition" in entry).map((entry) =>
          <li key={entry.id} className="rounded-xl border border-[#E6D9C9] bg-[#FFFCF7] px-3 py-3 text-[13px] leading-[1.4] sm:px-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-h-8 min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
                <h2 className="text-[14px] font-bold [overflow-wrap:anywhere]">{entry.name}</h2>
                <span className={badge}>{entry.type.name}</span>
              </div>
              <EntryActions entry={entry} editHref={href(page, { edit: entry.id })} deleteHref={href(page, { delete: entry.id })} />
            </div>
            <p className="mt-0.5 whitespace-pre-wrap [overflow-wrap:anywhere]">{entry.definition}</p>
            <p className="mt-2 whitespace-pre-wrap [overflow-wrap:anywhere]"><strong>Example:</strong>{" "}{entry.example_sentence}</p>
            <div className="mt-3 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-[#81766D]">
              <span>Created <RequestTime value={entry.created_at} /></span>
              <span>Updated <RequestTime value={entry.updated_at} /></span>
            </div>
          </li>
        )}
      </ul> : <TraceTable label="Term Types" headings={["NAME", "TERMS", "CREATED", ""]}
        tableClassName="min-w-[26rem] [&_td]:py-2.5!">
        {rows.filter((entry) => "terms" in entry).map((entry) => <tr key={entry.id}>
          <td className="w-full font-semibold [overflow-wrap:anywhere]">{entry.name}</td>
          <td className="text-center tabular-nums">{entry.terms[0].count}</td>
          <td className="whitespace-nowrap"><RequestTime value={entry.created_at} /></td>
          <td><EntryActions entry={entry} editHref={href(page, { edit: entry.id })} deleteHref={href(page, { delete: entry.id })} /></td>
        </tr>)}
      </TraceTable>)}
      {!rows.length && <EmptyTrace>{q ? "No entries match this search." : isTerm ? "No terms yet. Create a term type before adding your first term." : "No term types yet."}</EmptyTrace>}
      <TracePagination count={count} page={page} pageSize={dictionaryPageSize[kind]} size={rows.length} href={href} showCount={isTerm} />
      {(creating || editing || deleting) && <DictionaryDialog key={deleting ? `delete-${deleting.id}` : editing?.id ?? "new"} kind={kind}
        entry={deleting ?? editing} mode={deleting ? "delete" : editing ? "update" : "create"} options={options}
        closeHref={href()} triggerId={deleting ? `dictionary-delete-${deleting.id}` : editing ? `dictionary-edit-${editing.id}` : "dictionary-add"}
        action={isTerm ? saveTerm : saveTermType} />}
    </>}
  </ManagementFrame>;
}
