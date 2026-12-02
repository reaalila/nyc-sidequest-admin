import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireSuperAdmin } from "@/lib/admin-access";
import { REQUEST_UUID } from "@/lib/generation-requests";
import { getOutputSnapshot, itineraryHref } from "@/lib/llm-observability";
import { panel, Payload, RequestTime } from "../../../../../generation-requests/request-ui";
import { ManagementFrame, muted, secondaryButton, TraceHeading } from "../../../../llm-ui";

export default async function GeneratedItineraryPage({ params }: PageProps<"/llm-prompt-chains/[id]/itineraries/[outputId]">) {
  const admin = await requireSuperAdmin();
  const { id, outputId } = await params;
  if (!REQUEST_UUID.test(id) || !REQUEST_UUID.test(outputId)) notFound();
  const output = await getOutputSnapshot(admin, id, outputId);
  if (!output) notFound();
  if (output.sidequest_id) redirect(itineraryHref(id, output));

  return <ManagementFrame>
    <TraceHeading title={output.title} action={<Link href={`/llm-prompt-chains/${id}`} className={secondaryButton}><ArrowLeft aria-hidden size={15} /> Back to Prompt Chain</Link>}>
      Not saved · <RequestTime value={output.created_at} />
    </TraceHeading>
    <section className={`${panel} space-y-4`}>
      <h2 className="text-[16px] font-bold">Itinerary</h2>
      <div className="space-y-3">
        {output.rendered_guide.split(/\n\s*\n/).filter((part) => part.trim()).map((part, index) =>
          <div key={index} className="whitespace-pre-wrap rounded-xl border border-[#E6D9C9] bg-[#FAF5EB] p-4 text-[13px] leading-relaxed [overflow-wrap:anywhere]">{part}</div>
        )}
      </div>
      <Payload label="Structured itinerary" value={output.itinerary} />
      <p className={`${muted} break-all`}>Output ID {output.id}</p>
    </section>
  </ManagementFrame>;
}
