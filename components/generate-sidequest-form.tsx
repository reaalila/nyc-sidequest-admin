"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  ImageIcon,
  Loader2,
  RefreshCw,
  Save,
  Sparkles,
} from "lucide-react";

type PlacePhoto = {
  place: string;
  url: string;
  credit: string;
  license: string;
  sourceUrl: string;
  licenseUrl: string | null;
};

type Draft = {
  title: string;
  guide: string;
  userRequest: string;
  prompt: string;
  modelName: string;
  photoPlace: string;
  photoPlaces: string[];
  outputId?: string;
  photo?: PlacePhoto | null;
};

type Candidate = {
  slot: number;
  style: { id: string; name: string; slug: string };
  chainVersion: number;
  chainRunId: string | null;
} & (
  | { status: "succeeded"; outputId: string; draft: Draft }
  | { status: "failed"; error: string }
);

const fieldClass =
  "w-full min-w-0 rounded-xl border border-[#DED2C5] bg-[#FFFCF7] " +
  "px-3.5 py-3 text-[13px] leading-6 text-[#352D28] outline-none " +
  "placeholder:text-[#B1A397] focus:border-[#C58469] " +
  "focus:ring-2 focus:ring-[#C58469]/15";

export default function GenerateSidequestForm({ preview, defaultPreview = false }: {
  preview?: { id: string; version: number; total: number } | null;
  defaultPreview?: boolean;
}) {
  const router = useRouter();
  const requestCounter = useRef(0);
  const [requestText, setRequestText] = useState("");
  const [usePreview, setUsePreview] = useState(defaultPreview);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [selectedOutput, setSelectedOutput] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [photo, setPhoto] = useState<PlacePhoto | null>(null);
  const [generating, setGenerating] = useState(false);
  const [findingPhoto, setFindingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [photoMessage, setPhotoMessage] = useState("");
  const [saveError, setSaveError] = useState("");
  const [savedMessage, setSavedMessage] = useState("");

  async function searchPhoto(nextDraft: Draft, searchId: number) {
    const places = Array.from(
      new Set(
        [
          ...(nextDraft.photoPlaces ?? []),
          nextDraft.photoPlace,
        ].filter((value): value is string =>
          typeof value === "string" && value.trim().length > 0
        )
      )
    ).slice(0, 6);

    if (!places.length) {
      setPhotoMessage("No image locations were suggested for this itinerary.");
      return;
    }

    setFindingPhoto(true);
    setPhoto(null);
    setPhotoMessage("");

    try {
      for (const place of places) {
        if (requestCounter.current !== searchId) return;
        try {
          const response = await fetch(
            `/api/admin/sidequests/photo?place=${encodeURIComponent(place)}`,
            { cache: "no-store" }
          );
          if (!response.ok) continue;
          const data = await response.json();
          if (requestCounter.current !== searchId) return;

          if (data?.photo?.url && data?.photo?.sourceUrl) {
            setPhoto(data.photo as PlacePhoto);
            return;
          }
        } catch (photoError) {
          console.error("Photo lookup failed:", photoError);
        }
      }

      if (requestCounter.current === searchId) {
        setPhotoMessage("No appropriately licensed Wikimedia photo was found for these stops. You can retry or save without a photo.");
      }
    } finally {
      if (requestCounter.current === searchId) {
        setFindingPhoto(false);
      }
    }
  }

  async function generate() {
    const userRequest = requestText.trim();
    if (userRequest.length < 10 || userRequest.length > 500) {
      setError("Enter a request between 10 and 500 characters.");
      return;
    }

    const searchId = ++requestCounter.current;
    setGenerating(true);
    setCandidates([]);
    setSelectedOutput(null);
    setDraft(null);
    setPhoto(null);
    setFindingPhoto(false);
    setPhotoMessage("");
    setError("");
    setSaveError("");
    setSavedMessage("");

    try {
      const response = await fetch("/api/admin/sidequests/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ request: userRequest, ...(usePreview && preview ? { mixId: preview.id } : {}) }),
      });
      const result = await response.json().catch(() => null);
      if (requestCounter.current !== searchId) return;
      if (!response.ok) throw new Error(result?.error || "Could not generate the Sidequest.");
      if (Array.isArray(result?.candidates)) {
        setCandidates(result.candidates);
        return;
      }
      if (usePreview && preview) throw new Error("No draft mix results were returned.");
      if (!result?.draft) throw new Error("Could not generate the Sidequest.");
      const nextDraft = result.draft as Draft;
      setDraft(nextDraft);
      // The consumer app also searches for a real photo after generation.
      // Do not block the preview while a Wikimedia photo is being retrieved.
      void searchPhoto(nextDraft, searchId);
    } catch (err) {
      if (requestCounter.current === searchId) {
        setError(err instanceof Error ? err.message : "Generation failed.");
      }
    } finally {
      if (requestCounter.current === searchId) setGenerating(false);
    }
  }

  function chooseCandidate(candidate: Extract<Candidate, { status: "succeeded" }>) {
    if (draft && selectedOutput) {
      setCandidates((current) => current.map((item) =>
        item.status === "succeeded" && item.outputId === selectedOutput ? { ...item, draft } : item));
    }
    setSelectedOutput(candidate.outputId);
    setDraft(candidate.draft);
    setSaveError("");
    setPhoto(null);
    setFindingPhoto(false);
    void searchPhoto(candidate.draft, ++requestCounter.current);
  }

  async function saveDraft() {
    if (!draft || saving || findingPhoto) return;
    if (!draft.title.trim() || !draft.guide.trim()) {
      setSaveError("Enter a Sidequest title and itinerary before saving.");
      return;
    }

    setSaving(true);
    setSaveError("");
    setSavedMessage("");

    try {
      const response = await fetch("/api/admin/sidequests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...draft, photo, ...(selectedOutput ? { candidateMode: true, activeCandidate: !usePreview, outputId: selectedOutput } : {}) }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || typeof result?.id !== "string") {
        if (response.status === 400 && photo && result?.code === "invalid_photo_attribution") {
          setPhoto(null);
          setPhotoMessage("This photo’s attribution could not be verified. Try photo search again or save without a photo.");
        }
        throw new Error(
          result?.error || `Save failed (HTTP ${response.status}).`
        );
      }
      if (result.isPublished !== false) {
        throw new Error("The server could not verify unpublished status.");
      }

      setSavedMessage("Saved as unpublished. Opening Sidequest Details...");
      router.replace(`/sidequests/${result.id}`);
      router.refresh();
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : "Could not save your Sidequest."
      );
      setSaving(false);
    }
  }

  return (
    <section className="rounded-[18px] border border-[#E6D9C9] bg-[#FFFCF7] p-4 sm:p-5">
      <div className="border-b border-[#EAE0D3] pb-4">
        <h2 className="text-[21px] font-bold tracking-[-0.03em] text-[#352D28]">
          New AI-generated itinerary
        </h2>
        <p className="mt-1 text-[12px] text-[#81766D]">
          Describe the kind of NYC outing you want the AI to create.
        </p>
      </div>

      <div className="mt-5">
        <label htmlFor="new-sidequest-request" className="mb-2 block text-[12px] font-semibold text-[#352D28]">
          User Prompt
        </label>
        <textarea
          id="new-sidequest-request"
          value={requestText}
          onChange={(event) => {
            setRequestText(event.target.value);
            if (draft || candidates.length) {
              ++requestCounter.current;
              setDraft(null);
              setCandidates([]);
              setSelectedOutput(null);
              setPhoto(null);
              setFindingPhoto(false);
            }
            setError("");
            setSaveError("");
          }}
          rows={4}
          maxLength={500}
          placeholder="Plan a 2-hour walking tour of Greenwich Village with independent bookstores and a budget under $20."
          className={`${fieldClass} min-h-[110px] resize-y`}
          disabled={generating || saving}
        />
        <div className="mt-2 flex items-center justify-between gap-3">
          <span className="text-[11px] text-[#96887C]">10–500 characters</span>
          <span className="text-[11px] tabular-nums text-[#96887C]">{requestText.length}/500</span>
        </div>
      </div>

      {preview && <label className="mt-4 flex flex-wrap items-center gap-2 text-[13px] font-semibold text-[#352D28]">
        Workflow
        <select value={usePreview ? "preview" : "default"} disabled={generating || saving} className={`${fieldClass} max-w-sm`}
          onChange={(event) => {
            ++requestCounter.current;
            setUsePreview(event.target.value === "preview");
            setCandidates([]); setSelectedOutput(null); setDraft(null); setPhoto(null); setFindingPhoto(false);
            setPhotoMessage(""); setSaveError(""); setError("");
          }}>
          <option value="default">Default single itinerary</option>
          <option value="preview">Draft mix v{preview.version} · {preview.total} candidates</option>
        </select>
      </label>}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-[430px] text-[11px] leading-5 text-[#8C7E72]">
          Generate a preview first. Nothing is saved until you choose Save as Unpublished.
        </p>
        <button
          type="button"
          onClick={generate}
          disabled={generating || saving || requestText.trim().length < 10}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#352B26] px-4 text-[12px] font-semibold text-[#FFFCF7] hover:bg-[#57433A] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {generating ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
          {generating ? "Generating..." : draft ? "Regenerate with AI" : "Generate with AI"}
        </button>
      </div>

      {error && (
        <p role="alert" className="mt-5 rounded-xl border border-[#DAB7A5] bg-[#FFF2E9] p-3 text-[12px] text-[#995C44]">
          {error}
        </p>
      )}

      {candidates.length > 0 && <section className="mt-5 space-y-2" aria-label="Generated candidates">
        <h3 className="text-[16px] font-bold">{usePreview ? "Draft mix candidates" : "Itinerary candidates"}</h3>
        {candidates.map((candidate) => <div key={candidate.slot} className="rounded-xl border border-[#E6D9C9] bg-[#FAF5EB] px-3 py-2 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-semibold">Slot {candidate.slot} · {candidate.style.name}</p>
              <p className="text-xs text-[#68584D]">Chain v{candidate.chainVersion} · {candidate.status === "succeeded" ? "Generated" : "Failed"}</p>
            </div>
            {candidate.status === "succeeded" && <button type="button" disabled={generating || saving || selectedOutput === candidate.outputId}
              className="rounded-lg border border-[#DED2C5] bg-[#FFFCF7] px-3 py-2 text-xs font-semibold disabled:opacity-60"
              onClick={() => chooseCandidate(candidate)}>{selectedOutput === candidate.outputId ? "Selected" : "Select to edit or save"}</button>}
          </div>
          {candidate.status === "succeeded" ? <details className="mt-2">
            <summary className="cursor-pointer font-semibold">{candidate.draft.title}</summary>
            <p className="mt-2 whitespace-pre-wrap [overflow-wrap:anywhere]">{candidate.draft.guide}</p>
          </details> : <p className="mt-2 text-[#853F32]">{candidate.error}</p>}
          {candidate.chainRunId && <Link className="mt-2 inline-block text-xs font-semibold text-[#733F31] underline" href={`/llm-prompt-chains/${candidate.chainRunId}`} target="_blank" rel="noopener noreferrer">Inspect chain run</Link>}
        </div>)}
      </section>}

      {draft ? (
        <div className="mt-6 border-t border-[#EAE0D3] pt-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-[16px] font-bold text-[#352D28]">Review generated Sidequest</h3>
              <p className="mt-1 text-[11px] text-[#8C7E72]">Edit the title or itinerary before saving.</p>
            </div>
            <span className="rounded-full bg-[#F0DCC2] px-3 py-1 text-[10px] font-semibold text-[#895942]">
              AI-generated preview
            </span>
          </div>

          <div className="grid items-stretch gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,0.85fr)]">
            <div className="flex min-w-0 flex-col gap-4">
              <div>
                <label htmlFor="generated-title" className="mb-2 block text-[12px] font-semibold text-[#352D28]">
                  Sidequest Title
                </label>
                <input
                  id="generated-title"
                  value={draft.title}
                  maxLength={200}
                  onChange={(event) => setDraft({ ...draft, title: event.target.value })}
                  className={fieldClass}
                />
              </div>
              <div className="flex min-h-0 flex-1 flex-col">
                <label htmlFor="generated-itinerary" className="mb-2 block text-[12px] font-semibold text-[#352D28]">
                  Generated Itinerary
                </label>
                <textarea
                  key={draft.userRequest}
                  id="generated-itinerary"
                  value={draft.guide}
                  maxLength={60000}
                  onChange={(event) => setDraft({ ...draft, guide: event.target.value })}
                  rows={18}
                  className={`${fieldClass} min-h-[430px] flex-1 resize-y overflow-y-auto font-sans leading-[1.65]`}
                />
              </div>
            </div>

            <div className="min-w-0 space-y-3">
              <section className="overflow-hidden rounded-xl border border-[#E6D9C9] bg-[#FAF5EB]">
                <div className="flex items-center justify-between gap-3 border-b border-[#EAE0D3] px-4 py-3">
                  <h3 className="text-[12px] font-semibold text-[#352D28]">Photo</h3>
                  {photo && (
                    <a href={photo.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[11px] font-medium text-[#9B6853] hover:underline">
                      Source <ArrowUpRight size={13} />
                    </a>
                  )}
                </div>

                <div className="h-[260px] w-full bg-[#F3E9DC] sm:h-[330px] lg:h-[420px]">
                  {photo ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={photo.url}
                      alt={`Photograph of ${photo.place}`}
                      className="h-full w-full object-cover object-center"
                    />
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center gap-2 px-5 text-center text-[#8C7E72]">
                      {findingPhoto ? <Loader2 size={25} className="animate-spin" /> : <ImageIcon size={25} />}
                      <p className="text-[12px] font-medium">
                        {findingPhoto ? "Finding a real photo..." : "No photo selected"}
                      </p>
                      <p className="text-[11px] leading-5">
                        {findingPhoto ? "Searching Wikimedia Commons for the itinerary stops." : photoMessage || "Photo search will start after generation."}
                      </p>
                      {!findingPhoto && (
                        <button
                          type="button"
                          onClick={() => void searchPhoto(draft, ++requestCounter.current)}
                          className="mt-2 inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#D9CAB9] bg-[#FFFCF7] px-3 text-[11px] font-medium text-[#352D28] hover:border-[#C58469]"
                        >
                          <RefreshCw size={13} /> Try photo search again
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {photo && (
                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 border-t border-[#EAE0D3] px-3 py-2.5 text-[10px] leading-4 text-[#8C7E72]">
                    <span>Photo: {photo.credit}</span>
                    <span>·</span>
                    {photo.licenseUrl ? (
                      <a href={photo.licenseUrl} target="_blank" rel="noopener noreferrer" className="underline hover:text-[#9B6853]">
                        {photo.license}
                      </a>
                    ) : (
                      <span>{photo.license}</span>
                    )}
                    <span>·</span>
                    <a href={photo.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline hover:text-[#9B6853]">
                      Source
                    </a>
                  </div>
                )}
              </section>
              <p className="px-1 text-[11px] text-[#96887C]">
                Generated with {draft.modelName}
              </p>
            </div>
          </div>

          {/* Save errors are shown next to the Save button, not at the top of a long page. */}
          {saveError && (
            <p role="alert" className="mt-5 rounded-xl border border-[#DAB7A5] bg-[#FFF2E9] px-4 py-3 text-[12px] text-[#995C44]">
              {saveError}
            </p>
          )}
          {savedMessage && (
            <p role="status" className="mt-5 rounded-xl border border-[#D9E1D1] bg-[#F3F6ED] px-4 py-3 text-[12px] text-[#4B5D42]">
              {savedMessage}
            </p>
          )}

          <div className="mt-5 flex flex-wrap items-center justify-end gap-3 border-t border-[#EAE0D3] pt-5">
            <Link href="/sidequests" className="inline-flex h-10 items-center rounded-xl border border-[#DED2C5] bg-[#FFFCF7] px-5 text-[12px] font-medium text-[#352D28]">
              Cancel
            </Link>
            <button
              type="button"
              disabled={saving || generating || findingPhoto || !draft.title.trim() || !draft.guide.trim()}
              onClick={saveDraft}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#352B26] px-5 text-[12px] font-semibold text-white hover:bg-[#57433A] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
              {saving ? "Saving..." : findingPhoto ? "Finding photo..." : "Save as Unpublished"}
              {!saving && !findingPhoto && <ArrowRight size={14} />}
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-6 flex min-h-[180px] flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-[#DED2C5] bg-[#FAF5EB] p-6 text-center">
          <Sparkles size={24} className="text-[#B8846D]" />
          <h3 className="text-[14px] font-semibold text-[#352D28]">Your Sidequest preview will appear here</h3>
          <p className="max-w-sm text-[12px] leading-5 text-[#8C7E72]">
            Generate an itinerary to review its title, stops, and estimated costs before saving it.
          </p>
        </div>
      )}
    </section>
  );
}
