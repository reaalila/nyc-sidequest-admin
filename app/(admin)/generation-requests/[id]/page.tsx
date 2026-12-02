import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireSuperAdmin } from "@/lib/admin-access";
import {
  getGenerationRequest, getRequestItineraryStyles, getRequesters, requesterName, REQUEST_UUID,
  type ModelAttempt,
} from "@/lib/generation-requests";
import { EmptyTrace, TraceHeading } from "../../(llm)/llm-ui";
import { button, formatDuration, panel, RequestPageFrame, RequestTime } from "../request-ui";

const muted = "text-xs text-[#68584D]";

function RecordedText({ label, value }: { label: string; value: string | null }) {
  return <div className="min-w-0 pt-1">
    <h4 className="mb-1.5 text-[13px] font-bold">{label}</h4>
    {value === null || value === ""
      ? <p className={muted}>Not recorded.</p>
      : <pre className="max-w-full whitespace-pre-wrap font-mono text-xs leading-relaxed [overflow-wrap:anywhere]">{value}</pre>}
  </div>;
}

function AttemptCard({ attempt, style }: { attempt: ModelAttempt; style?: string }) {
  return <li className="min-w-0 space-y-2 rounded-xl bg-[#F8F0E5] p-3">
    <div className="space-y-2 [overflow-wrap:anywhere]">
      <h3 className="text-sm font-bold">{attempt.model?.name || attempt.model_identifier || "—"}</h3>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-xs">
        <dt className={muted}>Response ID</dt><dd className="min-w-0 font-mono">{attempt.id}</dd>
        <dt className={muted}>Created</dt><dd><RequestTime value={attempt.started_at} /></dd>
        <dt className={muted}>Itinerary Style</dt><dd>{style ?? "—"}</dd>
        <dt className={muted}>Processing</dt><dd>{formatDuration(attempt.processing_ms)}</dd>
      </dl>
    </div>
    <RecordedText label="System Prompt" value={attempt.system_prompt} />
    <RecordedText label="User Prompt" value={attempt.user_prompt} />
    <RecordedText label="Model Response" value={attempt.response_text} />
  </li>;
}

export default async function GenerationRequestDetailPage({ params }: PageProps<"/generation-requests/[id]">) {
  const admin = await requireSuperAdmin();
  const { id } = await params;
  if (!REQUEST_UUID.test(id)) notFound();
  const request = await getGenerationRequest(admin, id);
  if (!request) notFound();

  const [requesters, styles] = await Promise.all([
    getRequesters(admin, [request.requester_id]),
    getRequestItineraryStyles(admin, request.mix_id, request.runs.map((run) => run.chain_id)),
  ]);
  const profile = request.requester_id ? requesters.get(request.requester_id) : undefined;
  // The Users page matches profiles to Auth users by ID for their email.
  const authUser = profile && await admin.auth.admin.getUserById(profile.id);
  const email = authUser && !authUser.error ? authUser.data.user?.email : undefined;
  const attempts = request.runs.flatMap((run) => run.attempts.map((attempt) => ({
    attempt, run, step: run.steps.find((step) => step.id === attempt.step_run_id),
  }))).sort((a, b) => Date.parse(a.attempt.started_at) - Date.parse(b.attempt.started_at) ||
    a.run.mix_position - b.run.mix_position || (a.step?.definition.position ?? 0) - (b.step?.definition.position ?? 0) ||
    a.attempt.attempt_number - b.attempt.attempt_number || a.attempt.id.localeCompare(b.attempt.id));

  return <RequestPageFrame>
    <TraceHeading title="Sidequest Request" action={
      <Link href="/generation-requests" className={button}><ArrowLeft aria-hidden size={16} /> Back to Requests</Link>
    }>Review request metadata and responses.</TraceHeading>
    <dl className="mb-4 flex flex-wrap items-start gap-2 text-[11px] [overflow-wrap:anywhere]">
      <div className="flex w-fit min-w-0 max-w-full flex-wrap gap-x-2 gap-y-1 rounded-lg border border-[#DED2C5] px-2.5 py-1.5">
        <dt className="text-[#81766D]">Request ID</dt><dd className="font-mono font-medium text-[#26211E]">{request.id}</dd>
      </div>
      <div className="flex w-fit min-w-0 max-w-full flex-wrap gap-x-2 gap-y-1 rounded-lg border border-[#DED2C5] px-2.5 py-1.5">
        <dt className="text-[#81766D]">Created</dt><dd className="font-medium text-[#26211E]"><RequestTime value={request.started_at} /></dd>
      </div>
    </dl>
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <section className={`${panel} space-y-3`} aria-labelledby="request-details">
        <h2 id="request-details" className="text-lg font-bold">Request Details</h2>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-2 text-xs [overflow-wrap:anywhere]">
          <dt className={muted}>Request ID</dt><dd className="font-mono text-xs">{request.id}</dd>
          <dt className={muted}>Profile ID</dt><dd className="font-mono">{request.requester_id ?? "—"}</dd>
          <dt className={muted}>User</dt><dd>{requesterName(profile) || "—"}</dd>
          <dt className={muted}>Email</dt><dd>{email || "—"}</dd>
          <dt className="col-span-2 mt-1 text-[13px] font-bold">Original Request</dt>
          <dd className="col-span-2 whitespace-pre-wrap text-[13px] leading-relaxed">{request.user_request}</dd>
        </dl>
      </section>
      <section className={`${panel} space-y-3`} aria-labelledby="llm-responses">
        <div className="flex items-center justify-between gap-2">
          <h2 id="llm-responses" className="text-lg font-bold">LLM Responses</h2>
          <span className="shrink-0 rounded-md border border-[#E6D9C9] bg-[#F3E7D7] px-2 py-0.5 text-[11px] font-medium text-[#68584D]">{attempts.length} {attempts.length === 1 ? "response" : "responses"}</span>
        </div>
        {attempts.length ? <ol className="space-y-3">{attempts.map(({ attempt, run }) =>
          <AttemptCard key={attempt.id} attempt={attempt} style={styles.get(run.chain_id)} />)}</ol> : <EmptyTrace>No LLM responses recorded.</EmptyTrace>}
      </section>
    </div>
  </RequestPageFrame>;
}
