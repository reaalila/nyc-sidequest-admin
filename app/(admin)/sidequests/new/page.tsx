import Link from "next/link";
import { ArrowLeft, Sparkles } from "lucide-react";
import { requireSuperAdmin } from "@/lib/admin-access";
import { itineraryMixPreviewEnabled, maxPreviewCandidates } from "@/lib/configured-itinerary";
import { getDraftMix } from "@/lib/itinerary-pipeline";
import GenerateSidequestForm from "@/components/generate-sidequest-form";

export const dynamic = "force-dynamic";

export default async function NewSidequestPage({ searchParams }: PageProps<"/sidequests/new">) {
  const admin = await requireSuperAdmin();
  const query = await searchParams;
  const draft = itineraryMixPreviewEnabled() ? await getDraftMix(admin) : null;
  const total = draft?.entries.reduce((count, entry) => count + entry.itinerary_count, 0) ?? 0;
  const preview = draft && total >= 1 && total <= maxPreviewCandidates() ? { id: draft.id, version: draft.version, total } : null;

  return (
    <main className="min-h-full bg-[#FAF5EB] px-4 pb-8 pt-0 text-[#26211E] sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-6xl rounded-[24px] border border-[#E7D9CA] bg-[#F8F0E5] p-5 sm:p-6 lg:p-7">
        <header className="mb-5 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold text-[#A26750]">
              <Sparkles size={14} /> ADMIN GENERATOR
            </div>
            <h1 className="text-[30px] font-bold tracking-[-0.045em] sm:text-[34px]">
              Generate Sidequest
            </h1>
            <p className="mt-1.5 text-[13px] text-[#81766D]">
              Generate an NYC itinerary, review it, and save it as an unpublished draft.
            </p>
          </div>
          <Link
            href="/sidequests"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#DED2C5] bg-[#FFFCF7] px-3 text-[12px] font-medium text-[#352D28] transition-colors hover:border-[#C58469]"
          >
            <ArrowLeft size={14} /> Back to Sidequests
          </Link>
        </header>
        <GenerateSidequestForm preview={preview} defaultPreview={Boolean(preview && query.mix === preview.id)} />
      </div>
    </main>
  );
}
