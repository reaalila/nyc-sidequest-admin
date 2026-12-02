import { MAX_ITINERARY_COUNT } from "@/lib/itinerary-mix-limits.mjs";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { itineraryMixPreviewEnabled, maxPreviewCandidates } from "@/lib/configured-itinerary";
import { requireSuperAdmin } from "@/lib/admin-access";
import { getActiveMixVersion, getDraftMix, listPipelineStyles, MIX, numberedStyles, STYLES } from "@/lib/itinerary-pipeline";
import { EmptyTrace, ManagementFrame, managementButton, muted, TraceHeading, traceLink } from "../../(llm)/llm-ui";
import { CurrentMixStyles } from "../current-mix-styles";
import { MixPicker } from "../mix-picker";
import { activateMix, saveMix } from "../pipeline-actions";
import { PipelineDialog } from "../pipeline-dialog";
import { EditorActions, field, panel, pill, PipelineMessage, TextField } from "../pipeline-ui";

export default async function ItineraryMixPage({ searchParams }: PageProps<"/itinerary-mix">) {
  const admin = await requireSuperAdmin();
  const query = await searchParams;
  const [styles, mix, active] = await Promise.all([listPipelineStyles(admin, "created_at"), getDraftMix(admin), getActiveMixVersion(admin)]);
  const styleNumbers = new Map(numberedStyles(styles ?? []).map(({ style, number }) => [style.id, number]));
  const ordered = (mix?.entries ?? []).map((entry) => ({ ...entry, styleNumber: styleNumbers.get(entry.style_id) }));
  const candidateCount = ordered.reduce((count, entry) => count + entry.itinerary_count, 0);
  const alreadyActive = Boolean(mix && active?.mix_id === mix.id);
  const canActivate = Boolean(mix && active && !alreadyActive && candidateCount > 0 && candidateCount <= MAX_ITINERARY_COUNT);
  const previewAvailable = itineraryMixPreviewEnabled() && candidateCount > 0 && candidateCount <= maxPreviewCandidates();
  const available = styles?.filter((style) => !mix?.entries.some((entry) => entry.style_id === style.id))
    .sort((a, b) => a.slug.localeCompare(b.slug, "en-US")) ?? [];
  const q = typeof query.q === "string" ? query.q.trim().slice(0, 120) : "";
  const mixStyleCount = new Set(ordered.map(({ style_id }) => style_id)).size;
  const href = (extra: Record<string, string> = {}) => {
    const params = new URLSearchParams({ ...(q ? { q } : {}), ...extra });
    return params.size ? `${MIX}?${params}` : MIX;
  };
  const editing = mix?.entries.find((row) => row.id === query.edit);
  const deleting = mix?.entries.find((row) => row.id === query.delete);
  const entry = deleting ?? editing;
  const emphasizedPill = `${pill} border border-[#D5AB94] !bg-[#EEDACA] !text-[#733F31]`;

  return <ManagementFrame>
    <TraceHeading title="Itinerary Mix" action={mix && styles && <div className="flex gap-2">
      <span className={emphasizedPill}>{mixStyleCount} in Mix</span><span className={pill}>{styles.length} Available</span>
    </div>}>Manage the itinerary styles used in itinerary generation.</TraceHeading>
    <PipelineMessage result={query.result} />
    {!styles || !mix ? <EmptyTrace>Itinerary Mix requires the pipeline migration.</EmptyTrace> : <>
      {canActivate && active && query.activate === mix.id && <PipelineDialog title="Activate Mix" closeHref={href()} triggerId="activate-mix">
        <form action={activateMix}>
          <input type="hidden" name="confirm" value="yes" />
          <input type="hidden" name="draft" value={mix.id} />
          <input type="hidden" name="expected" value={active.mix_id} />
          <input type="hidden" name="revision" value={active.revision} />
          <p className="text-sm">Activate saved draft Version {mix.version}? Future Admin and Consumer generations will use this mix where active-mix generation is enabled.</p>
          <EditorActions closeHref={href()} submit="Activate Mix" />
        </form>
      </PipelineDialog>}
      {typeof query.activate === "string" && query.activate !== mix.id && <PipelineMessage result="activation-stale" />}
      {previewAvailable && <div className="mb-4 text-right text-xs"><Link className={traceLink} href={`/sidequests/new?mix=${mix.id}`}>Open isolated draft preview</Link></div>}
      <section className={`${panel} mb-4 space-y-3`}>
        <div><h2 className="text-[15px] font-bold">Add to Mix</h2><p className={muted}>Search styles, set an itinerary count, and add them to the mix.</p></div>
        <MixPicker key={mix.id} options={available} mixId={mix.id} max={MAX_ITINERARY_COUNT - candidateCount} action={saveMix} />
      </section>
      <CurrentMixStyles entries={ordered} initialSearch={q} mixPath={MIX} stylesPath={STYLES} countClassName={emphasizedPill}>
        <div className="flex justify-end">
          {canActivate
            ? <Link id="activate-mix" scroll={false} href={href({ activate: mix.id })} className={managementButton}>Activate Mix</Link>
            : <button type="button" disabled className={`${managementButton} opacity-50`}>Activate Mix</button>}
        </div>
      </CurrentMixStyles>
      {entry && !query.activate && <PipelineDialog title={deleting ? "Remove Style from Mix" : "Edit"} closeHref={href()} triggerId={`mix-${deleting ? "delete" : "edit"}-${entry.id}`}>
        <form action={saveMix}>
          <input type="hidden" name="operation" value={deleting ? "remove" : "update"} />
          <input type="hidden" name="expected" value={mix.id} />
          <input type="hidden" name="target" value={entry.id} />
          {deleting ? <>
            <input type="hidden" name="confirm" value="yes" />
            <p className="text-sm">Remove <strong>{entry.style.name}</strong> from the current draft mix?</p>
          </> : <div className="space-y-3">
            <TextField label="Itinerary Style">
              <span className="relative mt-1 block">
                <select name="style" className={`${field} mt-0! appearance-none pr-10`} defaultValue={entry.style_id} required>
                  <option value={entry.style_id}>{entry.style.name}</option>
                  {available.map((style) => <option key={style.id} value={style.id}>{style.name}</option>)}
                </select>
                <ChevronDown aria-hidden size={16} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[#81766D]" />
              </span>
            </TextField>
            <TextField label="Itinerary Count">
              <input name="count" type="number" className={field} min={1}
                max={Math.max(1, MAX_ITINERARY_COUNT - candidateCount + entry.itinerary_count)} step={1} defaultValue={entry.itinerary_count} required />
            </TextField>
          </div>}
          <EditorActions closeHref={href()} submit={deleting ? "Confirm delete" : "Save Changes"} />
        </form>
      </PipelineDialog>}
    </>}
  </ManagementFrame>;
}
