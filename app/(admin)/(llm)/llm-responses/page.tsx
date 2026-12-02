import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSuperAdmin } from "@/lib/admin-access";
import { listPipelineStyles, numberedStyles } from "@/lib/itinerary-pipeline";
import { LLM_RESPONSE_PAGE_SIZE, getLlmResponse, getResponseRunStyleIds, getTraceProfiles, listLlmResponses, llmListHref, parseLlmFilters, responsePreview } from "@/lib/llm-observability";
import { RequestSearch } from "../../generation-requests/request-search";
import { RequestTime } from "../../generation-requests/request-ui";
import { EmptyTrace, ManagementFrame, muted, responseModalHref, TraceHeading, TraceId, traceIdLink, traceLink, TracePagination, TraceTable } from "../llm-ui";
import ResponseDialog from "../response-dialog";
import { ResponseDetails } from "../response-details";

const path = "/llm-responses";

export default async function LlmResponsesPage({ searchParams }: PageProps<"/llm-responses">) {
  const admin = await requireSuperAdmin();
  const query = await searchParams;
  const filters = parseLlmFilters({ q: query.q, page: query.page, run: query.run }, []);
  const { rows, count, outOfRange, registryReady } = await listLlmResponses(admin, filters);
  if (outOfRange) redirect(llmListHref(path, filters, 1));

  const [runStyleIds, styles] = await Promise.all([
    getResponseRunStyleIds(admin, rows.map((row) => row.chain_run_id)),
    rows.length ? listPipelineStyles(admin, "created_at") : null,
  ]);
  const styleNumbers = new Map(numberedStyles(styles ?? []).map(({ style, number }) => [style.id, number]));
  const currentHref = llmListHref(path, filters);
  const selected = rows.find((row) => row.id === query.response);
  const response = selected ? await getLlmResponse(admin, selected.id) : null;
  const profiles = response ? await getTraceProfiles(admin, [response.step.run.request.requester_id]) : null;

  return <ManagementFrame>
    <TraceHeading title="LLM Responses">Review model responses and processing details.</TraceHeading>
    <RequestSearch search={filters.q} path={path} className="mb-3 flex max-w-lg"
      placeholder="Search responses, prompts, or IDs..." preservedParams={filters.run ? { run: filters.run } : undefined} />
    {!registryReady && <p className={`mb-3 ${muted}`}>Registered model IDs and related ID search require the registry migration.</p>}
    <TraceTable label="LLM responses" headings={["ID", "CREATED", "MODEL ID", "ITINERARY REQUEST", "PROFILE", "STYLE ID", "RESPONSE"]}
      tableClassName="min-w-[48rem] table-fixed [&_th:nth-child(2)]:w-[16%] [&_th:nth-child(4)]:w-[15%] [&_th:nth-child(6)]:w-[9%] [&_th:nth-child(7)]:w-[26%] [&_th]:px-3! [&_th]:py-2! [&_td]:px-3! [&_td]:py-1.5!">
      {rows.length ? rows.map((attempt) => {
        const detailsHref = responseModalHref(currentHref, attempt.id);
        const styleId = runStyleIds.get(attempt.chain_run_id);
        return <tr key={attempt.id}>
          <td><Link id={`response-${attempt.id}`} scroll={false} prefetch={false} className={`${traceIdLink} cursor-pointer hover:underline`} href={detailsHref}><TraceId id={attempt.id} /></Link></td>
          <td><RequestTime value={attempt.started_at} /></td>
          <td>{attempt.llm_model_id ? <Link prefetch={false} className={traceIdLink} href={`/llm-models?q=${attempt.llm_model_id}&edit=${attempt.llm_model_id}`}><TraceId id={attempt.llm_model_id} /></Link> : "—"}</td>
          <td><Link prefetch={false} className={traceIdLink} href={`/generation-requests/${attempt.request_id}`}><TraceId id={attempt.request_id} /></Link></td>
          <td>{attempt.requester_id ? <TraceId id={attempt.requester_id} /> : "—"}</td>
          <td className="tabular-nums">
            {styleId ? <span title={styleId} className="whitespace-nowrap">{styleNumbers.get(styleId) ?? <TraceId id={styleId} />}</span> : "—"}
          </td>
          <td><Link scroll={false} prefetch={false} className={`${traceLink} line-clamp-2 [overflow-wrap:anywhere]`} href={detailsHref}>{responsePreview(attempt.response_excerpt)}</Link></td>
        </tr>;
      }) : <tr><td colSpan={7}><EmptyTrace>No recorded responses match this search.</EmptyTrace></td></tr>}
    </TraceTable>
    <TracePagination count={count} page={filters.page} pageSize={LLM_RESPONSE_PAGE_SIZE} size={rows.length} href={(page) => llmListHref(path, filters, page)} />
    {response && profiles && <ResponseDialog closeHref={currentHref} triggerId={`response-${response.id}`}>
      <ResponseDetails response={response} profiles={profiles} />
    </ResponseDialog>}
  </ManagementFrame>;
}
