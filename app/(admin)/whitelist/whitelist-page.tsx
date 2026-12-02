import Link from "next/link";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { requireSuperAdmin } from "@/lib/admin-access";
import { listAllWhitelistEntries, whitelist, type WhitelistKind } from "@/lib/signup-whitelist";
import { EmptyTrace, managementButton, ManagementFrame, TraceHeading } from "../(llm)/llm-ui";
import { RegistrySuccessNotice } from "../(llm)/registry-success-notice";
import { saveDomain, saveEmailAddress } from "./whitelist-actions";
import { WhitelistDialog } from "./whitelist-dialog";
import { whitelistInput } from "./whitelist-style";

const icon = "inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-[#DED2C5] bg-[#FFFCF7] text-[#352D28] transition-colors hover:border-[#C58469] focus-visible:outline-2 focus-visible:outline-[#93533E]";
const messages = new Map([
  ["saved", "Entry saved."], ["deleted", "Entry deleted."],
  ["duplicate", "That entry already exists."],
  ["missing", "That entry no longer exists."], ["failed", "Unable to save the whitelist change."],
]);

export async function WhitelistPage({ kind, query }: { kind: WhitelistKind; query: Record<string, string | string[] | undefined> }) {
  const admin = await requireSuperAdmin();
  const { path } = whitelist[kind];
  const isDomain = kind === "domains";
  const title = isDomain ? "Domains" : "E-Mail Addresses";
  const label = isDomain ? "Domain" : "E-mail address";
  const action = isDomain ? saveDomain : saveEmailAddress;
  const href = (extra: Record<string, string> = {}) => {
    const params = new URLSearchParams(extra);
    return params.size ? `${path}?${params}` : path;
  };
  const { pending, rows } = await listAllWhitelistEntries(admin, kind);
  const deleting = rows.find((row) => row.id === query.delete);
  const editing = rows.find((row) => row.id === query.edit);
  const entry = deleting ?? editing;
  const message = query.result === "invalid"
    ? (isDomain ? "Enter a domain such as example.com." : "Enter a complete e-mail address.")
    : typeof query.result === "string" ? messages.get(query.result) : undefined;

  const success = (query.result === "saved" || query.result === "deleted") ? query.result : null;
  const notice = typeof query.notice === "string" ? query.notice : undefined;

  return <ManagementFrame>
    <TraceHeading title={title}>
      {isDomain ? "Only users with emails from these domains can sign up." : "Only users with these exact e-mail addresses can sign up."}
    </TraceHeading>
    <div className="max-w-xl">
      <form action={action} className="mb-4 flex items-center gap-2">
        <input type="hidden" name="operation" value="create" />
        <input name="value" type={isDomain ? "text" : "email"} aria-label={label} autoCapitalize="none"
          maxLength={isDomain ? 253 : 254} placeholder={isDomain ? "e.g. example.com" : "e.g. user@example.com"}
          required disabled={pending} className={`${whitelistInput} disabled:opacity-60`} />
        <button type="submit" disabled={pending} className={`${managementButton} disabled:opacity-60`}><Plus size={15} aria-hidden /> Add</button>
      </form>
      {pending ? <EmptyTrace>The Whitelist migration is pending. Saved entries and editing will be available after approval and application.</EmptyTrace> : <>
        {message && (success
          ? <RegistrySuccessNotice key={notice ?? success} result={success} message={message} notice={notice} durationMs={3000} />
          : <p role="status" className="mb-3 rounded-xl border border-[#E6D9C9] bg-[#FFFCF7] px-3 py-2 text-sm">{message}</p>)}
        {rows.length ? <ul className="divide-y divide-[#E7D9CA] rounded-xl border border-[#E6D9C9] bg-[#FFFCF7]">
          {rows.map((row) => <li key={row.id} className="flex items-center justify-between gap-3 px-3 py-2 text-[13px]">
            <span className="min-w-0 [overflow-wrap:anywhere]">{row.value}</span>
            <div className="flex shrink-0 gap-1.5">
              <Link scroll={false} id={`whitelist-edit-${row.id}`} href={href({ edit: row.id })} aria-label={`Edit ${row.value}`} title="Edit" className={icon}>
                <Pencil size={14} aria-hidden />
              </Link>
              <Link scroll={false} id={`whitelist-delete-${row.id}`} href={href({ delete: row.id })} aria-label={`Delete ${row.value}`} title="Delete"
                className={`${icon} text-[#853F32] hover:bg-[#F8E8DC]`}>
                <Trash2 size={14} aria-hidden />
              </Link>
            </div>
          </li>)}
        </ul> : <EmptyTrace>{isDomain ? "No domains registered." : "No e-mail addresses registered."}</EmptyTrace>}
        {entry && <WhitelistDialog key={`${deleting ? "delete" : "edit"}-${entry.id}`} entry={entry} deleting={Boolean(deleting)}
          isDomain={isDomain} closeHref={href()} action={action} />}
      </>}
    </div>
  </ManagementFrame>;
}
