import type { ReactNode } from "react";
import Link from "next/link";
import { recordedTemperature, type ResponseDetail } from "@/lib/llm-observability";
import { RecordedError, RequestTime } from "../generation-requests/request-ui";
import { muted, traceLink } from "./llm-ui";

function DetailField({ label, children }: { label: string; children: ReactNode }) {
  return <div>
    <dt className={muted}>{label}</dt>
    <dd className="mt-0.5 [overflow-wrap:anywhere]">{children}</dd>
  </div>;
}

function FullText({ label, value, monospace = false }: { label: string; value: string | null; monospace?: boolean }) {
  return <section className="space-y-1.5">
    <h3 className="text-[13px] font-semibold">{label}</h3>
    <div className="rounded-lg border border-[#E6D9C9] bg-[#FAF5EB] px-3 py-2.5">
      {!value ? <p className={muted}>— No {label.toLowerCase()} recorded.</p> :
        <pre className={`whitespace-pre-wrap text-[13px] leading-relaxed [overflow-wrap:anywhere] ${monospace ? "font-mono" : "[font-family:inherit]"}`}>{value}</pre>}
    </div>
  </section>;
}

export function ResponseDetails({ response, profiles }: {
  response: ResponseDetail;
  profiles: ReadonlyMap<string, { first_name: string | null; last_name: string | null }>;
}) {
  const { step } = response;
  const profileId = step.run.request.requester_id;
  const profile = profileId ? profiles.get(profileId) : undefined;
  const profileName = [profile?.first_name, profile?.last_name].filter(Boolean).join(" ");
  const temperature = response.request_config && typeof response.request_config === "object" &&
    "temperature" in response.request_config ? recordedTemperature(response.request_config.temperature) : null;

  return <div className="space-y-4">
    <dl className="grid grid-cols-1 gap-x-6 gap-y-2.5 text-[13px] sm:grid-cols-2">
      <DetailField label="ID">{response.id}</DetailField>
      <DetailField label="Created"><RequestTime value={response.started_at} /></DetailField>
      <DetailField label="Model">{response.model_identifier}</DetailField>
      <DetailField label="Itinerary Request ID">
        <Link prefetch={false} href={`/generation-requests/${step.run.request_id}`} className={traceLink}>{step.run.request_id}</Link>
      </DetailField>
      <DetailField label="Profile ID">{profileId ?? "—"}{profileName && <span className={`block ${muted}`}>{profileName}</span>}</DetailField>
      {response.itineraryStyle && <DetailField label="Itinerary Style">{response.itineraryStyle}</DetailField>}
      <DetailField label="Processing Time (s)">{response.processing_ms === null ? "—" : response.processing_ms / 1000}</DetailField>
      <DetailField label="Temperature">{temperature ?? "N/A"}</DetailField>
    </dl>
    <RecordedError code={response.error_code} message={response.error_message} />
    <FullText label="System Prompt" value={response.system_prompt} />
    <FullText label="User Prompt" value={response.user_prompt} />
    <FullText label="Model Response" value={response.response_text} monospace />
  </div>;
}
