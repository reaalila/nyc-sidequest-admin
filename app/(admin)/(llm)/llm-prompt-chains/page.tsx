import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSuperAdmin } from "@/lib/admin-access";
import { PROMPT_CHAIN_PAGE_SIZE, listChainRuns, llmListHref, parseLlmFilters } from "@/lib/llm-observability";
import { RequestSearch } from "../../generation-requests/request-search";
import { RequestTime } from "../../generation-requests/request-ui";
import { EmptyTrace, ManagementFrame, TraceHeading, traceIdLink, TracePagination, TraceTable } from "../llm-ui";

const path = "/llm-prompt-chains";
const idLink = `${traceIdLink} cursor-pointer select-text font-mono text-xs [overflow-wrap:anywhere] hover:underline`;

export default async function PromptChainsPage({ searchParams }: PageProps<"/llm-prompt-chains">) {
  const admin = await requireSuperAdmin();
  const { q, page } = await searchParams;
  const filters = parseLlmFilters({ q, page }, []);
  const { rows, count, outOfRange } = await listChainRuns(admin, filters);
  if (outOfRange) redirect(llmListHref(path, filters, 1));

  return <ManagementFrame>
    <TraceHeading title="LLM Prompt Chains">Review prompt chains and jump into their generated outputs.</TraceHeading>
    <RequestSearch search={filters.q} path={path} className="mb-3 flex max-w-lg"
      placeholder="Search by prompt chain ID or itinerary request ID..." />
    <TraceTable label="Prompt chain executions" headings={["ID", "CREATED", "ITINERARY REQUEST"]}
      tableClassName="min-w-[32rem] table-fixed [&_th:nth-child(2)]:w-[29%] [&_th]:py-2! [&_td]:py-2!">
      {rows.length ? rows.map((run) => <tr key={run.id}>
        <td><Link prefetch={false} className={idLink} href={`${path}/${run.id}`}>{run.id}</Link></td>
        <td><RequestTime value={run.started_at} /></td>
        <td><Link prefetch={false} className={idLink} href={`/generation-requests/${run.request_id}`}>{run.request_id}</Link></td>
      </tr>) : <tr><td colSpan={3}><EmptyTrace>{filters.q ? "No matching prompt chains found" : "No prompt chain executions recorded."}</EmptyTrace></td></tr>}
    </TraceTable>
    <TracePagination count={count} page={filters.page} pageSize={PROMPT_CHAIN_PAGE_SIZE} size={rows.length} href={(page) => llmListHref(path, filters, page)} />
  </ManagementFrame>;
}
