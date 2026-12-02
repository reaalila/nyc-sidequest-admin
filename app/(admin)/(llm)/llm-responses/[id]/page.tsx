import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSuperAdmin } from "@/lib/admin-access";
import { REQUEST_UUID } from "@/lib/generation-requests";
import { getLlmResponse, getTraceProfiles } from "@/lib/llm-observability";
import { ManagementFrame, secondaryButton, TraceHeading } from "../../llm-ui";
import { ResponseDetails } from "../../response-details";

export default async function LlmResponsePage({ params }: PageProps<"/llm-responses/[id]">) {
  const admin = await requireSuperAdmin();
  const { id } = await params;
  if (!REQUEST_UUID.test(id)) notFound();
  const response = await getLlmResponse(admin, id);
  if (!response) notFound();
  const profiles = await getTraceProfiles(admin, [response.step.run.request.requester_id]);
  return <ManagementFrame>
    <TraceHeading title="LLM Response Details" action={<Link href={`/llm-responses?run=${response.chain_run_id}`} className={secondaryButton}>Back to LLM Responses</Link>} />
    <ResponseDetails response={response} profiles={profiles} />
  </ManagementFrame>;
}
