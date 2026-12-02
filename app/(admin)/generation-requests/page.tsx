import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSuperAdmin } from "@/lib/admin-access";
import { GENERATION_REQUEST_PAGE_SIZE, getRequesters, listGenerationRequests, parseRequestFilters, requesterName, requestListHref } from "@/lib/generation-requests";
import { EmptyTrace, ManagementFrame, secondaryButton, TraceHeading, TraceId, traceLink, TraceTable } from "../(llm)/llm-ui";
import { RequestSearch } from "./request-search";
import { RequestTime } from "./request-ui";

export default async function GenerationRequestsPage({ searchParams }: PageProps<"/generation-requests">) {
  const admin = await requireSuperAdmin();
  const filters = parseRequestFilters(await searchParams);
  const { rows, count, outOfRange } = await listGenerationRequests(admin, filters);
  if (outOfRange) redirect(requestListHref(filters, 1));
  const requesters = await getRequesters(admin, rows.map((row) => row.requester_id));
  const totalPages = Math.max(1, Math.ceil(count / GENERATION_REQUEST_PAGE_SIZE));

  return <ManagementFrame>
    <TraceHeading title="Sidequest Requests">Review requests submitted for Sidequest generation.</TraceHeading>
    <RequestSearch search={filters.search} />
    {rows.length ? <TraceTable label="Sidequest Requests" headings={["ID", "User", "Created"]}
      tableClassName="min-w-[46rem] [&_td]:py-2!">
      {rows.map((row) => {
        const name = requesterName(row.requester_id ? requesters.get(row.requester_id) : undefined);
        return <tr key={row.id}>
          <td className="w-[24rem] whitespace-nowrap"><Link className={`${traceLink} select-text font-mono text-xs`} prefetch={false} href={`/generation-requests/${row.id}`}>{row.id}</Link></td>
          <td>{name || (row.requester_id ? <TraceId id={row.requester_id} /> : "—")}</td>
          <td className="whitespace-nowrap"><RequestTime value={row.started_at} /></td>
        </tr>;
      })}
    </TraceTable> : <EmptyTrace>{filters.search ? "No matching requests found" : "No generation requests recorded yet."}</EmptyTrace>}
    <nav aria-label="Request pages" className="mt-4 flex flex-wrap items-center justify-between gap-3">
      <p className="text-xs text-[#70665E]">{count.toLocaleString("en-US")} Total Sidequest {count === 1 ? "Request" : "Requests"}</p>
      <div className="flex flex-wrap items-center gap-2">
        {filters.page > 1
          ? <Link prefetch={false} className={secondaryButton} href={requestListHref(filters, filters.page - 1)}>Previous</Link>
          : <button type="button" disabled className={`${secondaryButton} opacity-50`}>Previous</button>}
        <span aria-current="page" className="text-xs font-medium tabular-nums text-[#70665E]">Page {filters.page} of {totalPages}</span>
        {filters.page < totalPages
          ? <Link prefetch={false} className={secondaryButton} href={requestListHref(filters, filters.page + 1)}>Next</Link>
          : <button type="button" disabled className={`${secondaryButton} opacity-50`}>Next</button>}
      </div>
    </nav>
  </ManagementFrame>;
}
