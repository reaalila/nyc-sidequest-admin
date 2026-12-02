import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Eye } from "lucide-react";
import { requireSuperAdmin } from "@/lib/admin-access";
import { getPipelineModels, listReservedStyleSlugs, getPipelineStyle, pipelineUuid, STYLES, type Step } from "@/lib/itinerary-pipeline";
import { ManagementFrame, muted, secondaryButton, TraceHeading } from "../../../(llm)/llm-ui";
import { PipelineDialog } from "../../pipeline-dialog";
import { iconButton, panel, PipelineMessage } from "../../pipeline-ui";
import { StyleForm } from "../../style-form";

function format(value: string) {
  return value === "json" ? "JSON" : value === "text" ? "Text" : value || "N/A";
}

export default async function ManageStepsPage({ params, searchParams }: PageProps<"/itinerary-styles/[id]">) {
  const admin = await requireSuperAdmin();
  const { id } = await params;
  if (!pipelineUuid.test(id)) notFound();
  const [style, query] = await Promise.all([getPipelineStyle(admin, id), searchParams]);
  if (!style) notFound();
  const path = `${STYLES}/${id}`;
  const steps = [...style.chain.steps].sort((a, b) => a.position - b.position);
  const modelNames = await getPipelineModels(admin, steps);
  const selected = steps.find((step) => step.id === query.step);
  const promptField = query.prompt === "system" ? "system" : query.prompt === "user" ? "user" : null;
  const prompt = selected?.kind === "llm" && promptField ? selected[`${promptField}_prompt_template`] : null;
  const duplicating = query.action === "duplicate";
  const reservedSlugs = duplicating ? await listReservedStyleSlugs(admin) : [];

  function promptLink(step: Step, kind: "system" | "user") {
    const value = step[`${kind}_prompt_template`];
    const title = kind === "system" ? "System Prompt" : "User Prompt";
    return step.kind === "llm" && value ? <Link id={`prompt-${kind}-${step.id}`} scroll={false}
      href={`${path}?step=${step.id}&prompt=${kind}`} aria-label={`View ${title} for step ${step.position}`}
      className={`${iconButton} size-7!`}><Eye size={14} aria-hidden /></Link> : "N/A";
  }

  return <ManagementFrame>
    <Link className={`${secondaryButton} mb-4 w-full`} href={STYLES}><ArrowLeft size={15} aria-hidden /> Back to All Styles</Link>
    <TraceHeading title={`Manage Steps for: ${style.name}`}>Adjust the pipeline order and configuration for this style.</TraceHeading>
    <div className="mb-4 flex flex-wrap items-center gap-3">
      <Link id="duplicate-step-style" href={`${path}?action=duplicate`} scroll={false} className={secondaryButton}>Duplicate Style</Link>
    </div>
    <PipelineMessage result={query.result} />
    <div className="grid items-stretch gap-4 border-t border-[#E6D9C9] pt-4 md:grid-cols-2">
      {steps.map((step) => {
        const isLlm = step.kind === "llm";
        const details = [
          ["Step ID", step.id],
          ["LLM Model", isLlm ? modelNames.get(`${step.provider_key}/${step.model_identifier}`) ?? "Unregistered" : "N/A"],
          ["LLM Model ID", isLlm ? step.model_identifier ?? "N/A" : "N/A"], ["Step Type", isLlm ? "LLM" : "Code"],
          ["Input Type", format(step.input_type)], ["Output Type", format(step.output_type)],
          ["System Prompt", promptLink(step, "system")], ["User Prompt", promptLink(step, "user")],
          ["Temperature", isLlm ? step.configured_temperature ?? "N/A" : "N/A"],
        ];
        return <article key={step.id} className={`${panel} flex flex-col p-3! sm:p-4!`}>
          <h2 className="text-[15px] font-bold">Step Number: {step.position}</h2>
          <p className={`${muted} mb-2 mt-0.5`}>{step.name}</p>
          <dl className="grid grid-cols-[minmax(6rem,auto)_minmax(0,1fr)] items-center gap-x-3 gap-y-1 text-xs">
            {details.map(([label, value]) => <div key={String(label)} className="contents">
              <dt className="text-[#68584D]">{label}</dt><dd className={`min-w-0 [overflow-wrap:anywhere] ${label === "Step ID" ? "select-text font-mono text-[11px]" : ""}`}>{value}</dd>
            </div>)}
          </dl>
        </article>;
      })}
    </div>
    {duplicating ? <PipelineDialog title="Duplicate Style" closeHref={path} triggerId="duplicate-step-style">
      <StyleForm reservedSlugs={reservedSlugs} operation="duplicate" style={style} fromSteps closeHref={path} />
    </PipelineDialog> : prompt && selected && promptField && <PipelineDialog title={promptField === "system" ? "System Prompt" : "User Prompt"}
      closeHref={path} triggerId={`prompt-${promptField}-${selected.id}`}>
      <p className={`${muted} mb-2`}>Step {selected.position} · {selected.id}</p>
      <pre className="whitespace-pre-wrap rounded-lg border border-[#E6D9C9] bg-[#FAF5EB] p-3 font-sans text-[13px] leading-relaxed [overflow-wrap:anywhere]">{prompt}</pre>
    </PipelineDialog>}
  </ManagementFrame>;
}
