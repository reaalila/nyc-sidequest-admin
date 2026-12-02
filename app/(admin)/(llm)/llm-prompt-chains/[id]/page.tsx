import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireSuperAdmin } from "@/lib/admin-access";
import { REQUEST_UUID } from "@/lib/generation-requests";
import { getChainRun, getLlmResponse, getTraceProfiles, getTraceVoteCount, itineraryHref, itineraryPreview, recordedPhotoUrl, recordedTemperature, responsePreview, stepFormatLabel } from "@/lib/llm-observability";
import { formatDuration, RecordedError, RequestTime, statusLabel } from "../../../generation-requests/request-ui";
import { EmptyTrace, ManagementFrame, muted, responseModalHref, secondaryButton, TraceHeading, TraceId, traceIdLink, TraceProfile, traceLink, TraceTable } from "../../llm-ui";
import ResponseDialog from "../../response-dialog";
import { ResponseDetails } from "../../response-details";

const box = "min-w-0 rounded-[18px] border border-[#E6D9C9] bg-[#FFFCF7] p-4 sm:p-5";
const label = "text-[15px] font-bold tracking-[-0.025em]";

export default async function PromptChainPage({ params, searchParams }: PageProps<"/llm-prompt-chains/[id]">) {
  const admin = await requireSuperAdmin();
  const { id } = await params;
  if (!REQUEST_UUID.test(id)) notFound();
  const run = await getChainRun(admin, id);
  if (!run) notFound();

  const { chain } = run.slot;
  const steps = run.steps;
  const attempts = steps.flatMap((step) => [...step.attempts].sort((a, b) => a.attempt_number - b.attempt_number)
    .map((attempt) => ({ ...attempt, step })));
  const output = run.output;
  const itineraryCount = output ? 1 : 0;
  const saved = output?.saved;
  const requesterId = run.request.requester_id;
  const destination = output && itineraryHref(run.id, output);
  const photoUrl = recordedPhotoUrl(saved?.photo);
  const requestHref = `/generation-requests/${run.request.id}`;
  const chainHref = `/llm-prompt-chains/${run.id}`;
  const { response: responseId } = await searchParams;
  const selected = attempts.find((attempt) => attempt.id === responseId);
  const [profiles, votes, response] = await Promise.all([
    getTraceProfiles(admin, [requesterId, saved?.user_id]),
    getTraceVoteCount(admin, saved?.id),
    selected ? getLlmResponse(admin, selected.id) : null,
  ]);
  const incomplete = run.error_code === "observability_incomplete" ||
    (run.status === "succeeded" && (!output || steps.some((step) => step.status === "running") ||
      chain.definitions.some((definition) => !steps.some((step) => step.definition.position === definition.position))));

  return <ManagementFrame>
    <TraceHeading title="LLM Prompt Chain" action={<Link href="/llm-prompt-chains" className={secondaryButton}><ArrowLeft aria-hidden size={15} /> Back to Prompt Chains</Link>}>
      Prompt chain details and generated outputs.
    </TraceHeading>

    <div className="space-y-5">
      <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
        <section className={box}>
          <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className={label}>Prompt Chain Details</h2>
              <p className={muted}>Chain metadata and source request.</p>
            </div>
            <Link prefetch={false} className={secondaryButton} href={requestHref}>View Itinerary Request</Link>
          </div>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-[13px]">
            <dt className="text-[#81766D]">Prompt Chain ID</dt><dd className="break-all font-mono text-xs">{run.id}</dd>
            <dt className="text-[#81766D]">Created</dt><dd><RequestTime value={run.started_at} /></dd>
            <dt className="text-[#81766D]">Itinerary Request ID</dt><dd className="break-all font-mono text-xs">{run.request.id}</dd>
            {"itineraryStyle" in run && run.itineraryStyle && <>
              <dt className="text-[#81766D]">Itinerary Style</dt><dd>{run.itineraryStyle}</dd>
            </>}
          </dl>
        </section>

        <section className={box}>
          <h2 className={label}>Generated Output</h2>
          <p className={muted}>Totals for this chain run.</p>
          <dl className="mt-3 grid grid-cols-2 gap-2.5">
            {[["Itineraries", output ? 1 : 0], ["LLM Responses", attempts.length]].map(([name, count]) =>
              <div key={name} className="rounded-xl border border-[#E6D9C9] bg-[#F3E7D7] px-3 py-2.5">
                <dt className={muted}>{name}</dt><dd className="text-[22px] font-bold tabular-nums">{count}</dd>
              </div>)}
          </dl>
        </section>
      </div>

      <section className="min-w-0 space-y-2">
        <div><h2 className={label}>Prompt Chain Steps</h2><p className={muted}>{steps.length} step {steps.length === 1 ? "execution" : "executions"} for this prompt chain.</p></div>
        {incomplete && <p className="rounded-lg bg-[#F7E9C9] px-3 py-2 text-[13px] text-[#654A18]">Incomplete trace. Some execution records are missing or unfinished.</p>}
        <RecordedError code={run.error_code} message={run.error_message} />
        {steps.length ? <TraceTable label="Prompt Chain Steps" headings={["ID", "EXECUTION #", "STEP TYPE", "MODEL", "INPUT", "OUTPUT", "TEMP"]}>
          {steps.map((step, index) => {
            const models = step.definition.kind === "llm" ? [...new Set(step.attempts.map((attempt) => attempt.model_identifier))] : [];
            const temperatures = [...new Set(step.attempts.map((attempt) => recordedTemperature(attempt.temperature)).filter((value) => value !== null))];
            return <tr key={step.id}>
              <td><span className="block max-w-36 break-all font-mono text-[10px]">{step.id}</span></td>
              <td className="tabular-nums">{index + 1}</td>
              <td className="min-w-32">
                <strong>{step.definition.name}</strong>
                <p className={muted}>
                  Step {step.definition.position}{(step.execution_number > 1 || step.status === "failed") && ` · Attempt ${step.execution_number}`}
                  {step.status !== "succeeded" && <> · <span className={step.status === "failed" ? "font-semibold text-[#733F31]" : undefined}>{statusLabel(step.status)}</span></>}
                </p>
              </td>
              <td className="break-words">{models.length ? models.join(", ") : "—"}</td>
              <td>{stepFormatLabel(step.definition.input_type)}</td>
              <td>{stepFormatLabel(step.definition.output_type)}</td>
              <td>{temperatures.length ? temperatures.join(", ") : "—"}</td>
            </tr>;
          })}
        </TraceTable> : <EmptyTrace>No step executions recorded for this run.</EmptyTrace>}
      </section>

      <section className="min-w-0 space-y-2">
        <div><h2 className={label}>Itineraries</h2><p className={muted}>{itineraryCount} {itineraryCount === 1 ? "itinerary" : "itineraries"} generated for this prompt chain.</p></div>
        <TraceTable label="Itineraries" headings={["ID", "CREATED", "CONTENT", "IMAGE", "PROFILE", "PUBLISHED", "VOTES"]}>
          {output && destination ? <tr>
            <td><Link href={destination} prefetch={false} className={traceIdLink}><TraceId id={output.id} /></Link>
            </td>
            <td className="min-w-28"><RequestTime value={output.created_at} /></td>
            <td className="min-w-48">
              <Link href={destination} prefetch={false} className={traceLink}>{output.title}</Link>
              <p className={`${muted} max-w-48 truncate`}>{itineraryPreview(output.rendered_guide)}</p>
            </td>
            <td>{photoUrl ? <Link href={destination} prefetch={false} aria-label={`Open ${output.title}`}>
              <Image src={photoUrl} alt={`Photo for ${output.title}`} width={56} height={44} unoptimized className="h-11 w-14 rounded-lg object-cover" />
            </Link> : <span className={muted}>No image</span>}</td>
            <td><TraceProfile id={saved?.user_id ?? requesterId} profiles={profiles} /></td>
            <td>{saved?.is_published ? "Yes" : "No"}</td>
            <td>{votes ?? "—"}</td>
          </tr> : <tr><td colSpan={7} className={muted}>No itinerary recorded.</td></tr>}
        </TraceTable>
      </section>

      <section className="min-w-0 space-y-2">
        <div><h2 className={label}>LLM Responses</h2><p className={muted}>{attempts.length} model {attempts.length === 1 ? "response" : "responses"} tied to this chain.</p></div>
        <TraceTable label="LLM Responses" headings={["ID", "CREATED", "MODEL", "ITINERARY REQUEST", "PROFILE", "STEP", "TEMP", "PROCESSING", "RESPONSE"]}>
          {attempts.length ? attempts.map((attempt) => <tr key={attempt.id}>
            <td><Link id={`response-${attempt.id}`} scroll={false} prefetch={false} className={traceIdLink} href={responseModalHref(chainHref, attempt.id)}><TraceId id={attempt.id} /></Link></td>
            <td className="min-w-28"><RequestTime value={attempt.started_at} /></td>
            <td className="whitespace-nowrap">{attempt.model_identifier}</td>
            <td><Link prefetch={false} className={traceLink} href={requestHref}><TraceId id={run.request.id} /></Link></td>
            <td><TraceProfile id={requesterId} profiles={profiles} /></td>
            <td className="min-w-32">{attempt.step.definition.name}{attempt.attempt_number > 1 && <p className={muted}>Attempt {attempt.attempt_number}</p>}</td>
            <td>{recordedTemperature(attempt.temperature) ?? "—"}</td>
            <td className="whitespace-nowrap">{formatDuration(attempt.processing_ms)}</td>
            <td className="min-w-56 max-w-72">
              <Link scroll={false} prefetch={false} className={`${traceLink} line-clamp-2 break-words [overflow-wrap:anywhere]`} href={responseModalHref(chainHref, attempt.id)}>{responsePreview(attempt.response_text)}</Link>
              {attempt.status !== "accepted" && <p className={muted}>{statusLabel(attempt.status)}</p>}
            </td>
          </tr>) : <tr><td colSpan={9} className={muted}>No model attempts recorded.</td></tr>}
        </TraceTable>
      </section>
    </div>
    {response && <ResponseDialog closeHref={chainHref} triggerId={`response-${response.id}`}>
      <ResponseDetails response={response} profiles={profiles} />
    </ResponseDialog>}
  </ManagementFrame>;
}
