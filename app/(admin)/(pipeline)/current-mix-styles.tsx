"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { Pencil, Trash2 } from "lucide-react";
import { formatDate } from "@/lib/admin-dates";
import type { MixEntry } from "@/lib/itinerary-pipeline";
import { EmptyTrace, muted, traceLink, TraceSearch, TraceTable } from "../(llm)/llm-ui";
import { matchesMixStyle } from "./mix-search";
import { panel } from "./pipeline-ui";

const mixAction = "inline-flex size-8 shrink-0 items-center justify-center rounded text-[#733F31] transition-colors hover:bg-[#F3E7D7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93533E]";

export function CurrentMixStyles({ entries, initialSearch, mixPath, stylesPath, countClassName, children }: {
  entries: (MixEntry & { styleNumber?: string })[];
  initialSearch: string;
  mixPath: string;
  stylesPath: string;
  countClassName: string;
  children: ReactNode;
}) {
  const [search, setSearch] = useState(initialSearch);
  const matches = entries.filter(({ style }) => matchesMixStyle(style, search));

  function mixEntryHref(action: "edit" | "delete", id: string) {
    const params = new URLSearchParams({ [action]: id });
    if (search.trim()) params.set("q", search.trim());
    return `${mixPath}?${params}`;
  }

  return <section className={`${panel} space-y-3`}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-[15px] font-bold">Current Mix Styles</h2><p className={muted}>View and manage all itinerary styles in the mix.</p></div>
      <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
        <div className="min-w-0 flex-1 sm:w-[375px] sm:flex-none">
          <TraceSearch q={initialSearch} value={search} onChange={setSearch} placeholder="Search current mix styles by name or slug..." />
        </div>
        <span className={countClassName}>{matches.length} Shown</span>
      </div>
    </div>
    {matches.length ? <TraceTable label="Current Mix Styles" headings={["ID", "ITINERARY STYLE", "ITINERARY COUNT", "CREATED", "ACTIONS"]}
      tableClassName="min-w-[44rem] [&_td]:relative [&_td]:py-2!">
      {matches.map((row) => <tr key={row.id}>
        <td className={`min-w-16 tabular-nums ${row.styleNumber ? "whitespace-nowrap" : "[overflow-wrap:anywhere]"}`}>
          <span title={row.styleNumber ? `Display number ${row.styleNumber}. Record UUID: ${row.style_id}` : undefined}>
            {row.styleNumber ?? row.style_id}
          </span>
        </td>
        <td className="w-full min-w-52 max-w-80 [overflow-wrap:anywhere]">
          <Link href={`${stylesPath}/${row.style_id}`} className={traceLink}>{row.style.name}</Link>
          <p className={muted}>{row.style.slug}</p>
          <p className={`line-clamp-2 ${muted}`}>{row.style.description}</p>
        </td>
        <td className="tabular-nums">{row.itinerary_count}</td>
        <td className="whitespace-nowrap"><time dateTime={row.created_at}>{formatDate(row.created_at, "—")}</time></td>
        <td><div className="flex gap-1.5">
          <Link id={`mix-edit-${row.id}`} scroll={false} href={mixEntryHref("edit", row.id)} aria-label={`Edit ${row.style.name}`}
            title="Edit" className={mixAction}><Pencil size={16} aria-hidden /></Link>
          <Link id={`mix-delete-${row.id}`} scroll={false} href={mixEntryHref("delete", row.id)} aria-label={`Delete ${row.style.name}`}
            title="Delete" className={mixAction}><Trash2 size={16} aria-hidden /></Link>
        </div></td>
      </tr>)}
    </TraceTable> : <EmptyTrace>{search.trim() ? "No matching styles found" : "The draft mix has no styles yet."}</EmptyTrace>}
    {children}
  </section>;
}
