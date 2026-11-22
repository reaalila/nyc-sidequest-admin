import type { ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";

import {
  ArrowLeft,
  ArrowUpRight,
  ChevronDown,
  Clock3,
  ImageIcon,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";

import { requireSuperAdmin } from "@/lib/admin-access";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ id: string }>;
};

type SavedPhoto = {
  url: string;
  place: string | null;
  credit: string | null;
  license: string | null;
  sourceUrl: string | null;
  licenseUrl: string | null;
};

// --------------------------------------------
// HELPERS
// --------------------------------------------

function formatDateTime(value: string | null) {
  if (!value) return "Not recorded";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not recorded";
  }

  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZoneName: "short",
  }).format(date);
}

function getSavedPhoto(value: unknown): SavedPhoto | null {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value)
  ) {
    return null;
  }

  const data = value as Record<string, unknown>;

  if (typeof data.url !== "string") {
    return null;
  }

  return {
    url: data.url,

    place:
      typeof data.place === "string"
        ? data.place
        : null,

    credit:
      typeof data.credit === "string"
        ? data.credit
        : null,

    license:
      typeof data.license === "string"
        ? data.license
        : null,

    sourceUrl:
      typeof data.sourceUrl === "string"
        ? data.sourceUrl
        : null,

    licenseUrl:
      typeof data.licenseUrl === "string"
        ? data.licenseUrl
        : null,
  };
}

function safeUrl(value: string | null) {
  if (!value) return null;

  try {
    const url = new URL(value);

    return ["http:", "https:"].includes(url.protocol)
      ? url.href
      : null;
  } catch {
    return null;
  }
}

function isItineraryStop(section: string) {
  return /^\s*(?:\d+[.)]\s+|STOP\s+\d+\b)/i.test(
    section
  );
}

// --------------------------------------------
// REUSABLE PANEL
// --------------------------------------------

function Panel({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="min-w-0 overflow-hidden rounded-xl border border-[#E6D9C9] bg-[#FAF5EB]">
      <div className="flex min-h-[44px] items-center justify-between gap-3 border-b border-[#EAE0D3] px-4 py-3">
        <h3 className="text-[12px] font-semibold text-[#352D28]">
          {title}
        </h3>

        {action}
      </div>

      {children}
    </section>
  );
}

// --------------------------------------------
// METADATA ROW
// --------------------------------------------

function MetadataRow({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: ReactNode;
  mono?: boolean;
}) {
  return (
    <div className="grid grid-cols-[95px_minmax(0,1fr)] gap-3 border-b border-[#EAE0D3] py-2.5 last:border-b-0">
      <dt className="text-[11px] font-medium text-[#8C7E72]">
        {label}
      </dt>

      <dd
        className={`min-w-0 break-words text-[11px] font-medium text-[#352D28] ${
          mono
            ? "break-all font-mono text-[10px]"
            : ""
        }`}
      >
        {value}
      </dd>
    </div>
  );
}

// --------------------------------------------
// EXPANDABLE PROMPT SECTION
// --------------------------------------------

function ExpandableSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <details className="group overflow-hidden rounded-xl border border-[#E6D9C9] bg-[#FFFCF7]">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5 outline-none transition-colors hover:bg-[#FAF5EB] focus-visible:ring-2 focus-visible:ring-[#C58469] marker:hidden [&::-webkit-details-marker]:hidden">
        <h3 className="text-[12px] font-semibold text-[#352D28]">
          {title}
        </h3>

        <ChevronDown
          size={17}
          strokeWidth={1.8}
          className="shrink-0 text-[#917E70] transition-transform duration-200 group-open:rotate-180"
        />
      </summary>

      <div className="border-t border-[#EAE0D3] px-4 py-4">
        {children}
      </div>
    </details>
  );
}

// --------------------------------------------
// ITINERARY CONTENT
// --------------------------------------------

function ItinerarySections({
  sections,
}: {
  sections: string[];
}) {
  return (
    <div className="space-y-3">
      {sections.map((section, index) => {
        const isStop = isItineraryStop(section);

        return (
          <div
            key={index}
            className={
              isStop
                ? "rounded-lg border-l-[3px] border-[#C58469] bg-[#FFFCF7] px-3 py-2.5"
                : "px-0.5"
            }
          >
            <p
              className={`whitespace-pre-wrap break-words ${
                isStop
                  ? "font-medium text-[#352D28]"
                  : ""
              }`}
            >
              {section}
            </p>
          </div>
        );
      })}
    </div>
  );
}

// --------------------------------------------
// SIDEQUEST DETAILS PAGE
// --------------------------------------------

export default async function SidequestDetailsPage({
  params,
}: PageProps) {
  // Restrict access to super admins.
  const admin = await requireSuperAdmin();

  const { id } = await params;

  const uuidPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  if (!uuidPattern.test(id)) {
    notFound();
  }

  // ------------------------------------------
  // FETCH SIDEQUEST DATA FROM SUPABASE
  // ------------------------------------------

  const [
    sidequestResult,
    promptsResult,
    upvotesResult,
    downvotesResult,
  ] = await Promise.all([
    admin
      .from("sidequests")
      .select(
        "id, user_id, title, user_request, generated_guide, is_published, created_at, photo"
      )
      .eq("id", id)
      .maybeSingle(),

    admin
      .from("sidequest_generation_prompts")
      .select("prompt, model_name, created_at")
      .eq("sidequest_id", id)
      .order("created_at", {
        ascending: false,
      })
      .limit(5),

    admin
      .from("sidequest_votes")
      .select("sidequest_id", {
        count: "exact",
        head: true,
      })
      .eq("sidequest_id", id)
      .eq("vote", 1),

    admin
      .from("sidequest_votes")
      .select("sidequest_id", {
        count: "exact",
        head: true,
      })
      .eq("sidequest_id", id)
      .eq("vote", -1),
  ]);

  if (sidequestResult.error) {
    console.error(
      "Sidequest details query error:",
      sidequestResult.error.message
    );

    throw new Error(
      "Unable to load Sidequest details."
    );
  }

  const sidequest = sidequestResult.data;

  if (!sidequest) {
    notFound();
  }

  if (
    promptsResult.error ||
    upvotesResult.error ||
    downvotesResult.error ||
    upvotesResult.count === null ||
    downvotesResult.count === null
  ) {
    console.error("Related Sidequest data error:", {
      prompts: promptsResult.error?.message,
      upvotes: upvotesResult.error?.message,
      downvotes: downvotesResult.error?.message,
    });

    throw new Error(
      "Unable to load Sidequest metadata."
    );
  }

  // ------------------------------------------
  // CREATOR INFORMATION
  // ------------------------------------------

  const creatorResult = await admin
    .from("profiles")
    .select("first_name, last_name")
    .eq("id", sidequest.user_id)
    .maybeSingle();

  if (creatorResult.error) {
    throw new Error(
      "Unable to load creator profile."
    );
  }

  const creatorName =
    [
      creatorResult.data?.first_name,
      creatorResult.data?.last_name,
    ]
      .filter(Boolean)
      .join(" ")
      .trim() || "Unknown creator";

  // ------------------------------------------
  // PREPARE DISPLAY DATA
  // ------------------------------------------

  const prompts = promptsResult.data ?? [];
  const latestPrompt = prompts[0];

  const upvotes = upvotesResult.count;
  const downvotes = downvotesResult.count;
  const totalVotes = upvotes + downvotes;

  const positivePercent =
    totalVotes > 0
      ? (upvotes / totalVotes) * 100
      : 0;

  const negativePercent =
    totalVotes > 0
      ? (downvotes / totalVotes) * 100
      : 0;

  const published =
    sidequest.is_published === true;

  const photo = getSavedPhoto(
    sidequest.photo
  );

  const photoUrl = safeUrl(
    photo?.url ?? null
  );

  const photoSourceUrl = safeUrl(
    photo?.sourceUrl ?? null
  );

  const photoLicenseUrl = safeUrl(
    photo?.licenseUrl ?? null
  );

  const guide =
    typeof sidequest.generated_guide === "string"
      ? sidequest.generated_guide
      : "";

  const guideSections = guide
    .split(/\n\s*\n/)
    .map((section) => section.trim())
    .filter(Boolean);

  const createdAt = formatDateTime(
    sidequest.created_at
  );

  // ------------------------------------------
  // PAGE
  // ------------------------------------------

  return (
    <main className="min-h-full bg-[#FAF5EB] px-4 pb-8 pt-0 text-[#26211E] sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-6xl rounded-[24px] border border-[#E7D9CA] bg-[#F8F0E5] p-5 sm:p-6 lg:p-7">

        {/* PAGE HEADER */}
        <header className="mb-5 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-[30px] font-bold tracking-[-0.045em] sm:text-[34px]">
              Sidequest Details
            </h1>

            <p className="mt-1.5 text-[13px] text-[#81766D]">
              Review itinerary content, photos, and generation details.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/sidequests"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#DED2C5] bg-[#FFFCF7] px-3 text-[12px] font-medium text-[#352D28] transition-colors hover:border-[#C58469]"
            >
              <ArrowLeft size={14} />
              Back to Sidequests
            </Link>

            <Link
              href={`/sidequests/${id}/edit`}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#352B26] px-3.5 text-[12px] font-medium text-[#FFFCF7] transition-colors hover:bg-[#57433A]"
            >
              Edit Sidequest
              <ArrowUpRight size={14} />
            </Link>
          </div>
        </header>

        {/* MAIN CONTENT CONTAINER */}
        <section className="rounded-[18px] border border-[#E6D9C9] bg-[#FFFCF7] p-4 sm:p-5">

          {/* STATUS AND TITLE */}
          <div className="mb-5 border-b border-[#EAE0D3] pb-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[10px] font-semibold ${
                  published
                    ? "bg-[#F0DCC2] text-[#895942]"
                    : "bg-[#F1ECE5] text-[#74695F]"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    published
                      ? "bg-[#C58469]"
                      : "bg-[#A69B91]"
                  }`}
                />

                {published
                  ? "Published"
                  : "Unpublished"}
              </span>

              <span className="inline-flex items-center gap-1.5 text-[11px] text-[#8C7E72]">
                <Clock3 size={12} />
                Created {createdAt}
              </span>
            </div>

            <h2 className="mt-3 break-words text-[21px] font-bold leading-tight tracking-[-0.025em] sm:text-[24px]">
              {sidequest.title ||
                "Untitled Sidequest"}
            </h2>
          </div>

          {/* ====================================
              TWO-COLUMN LAYOUT

              LEFT:
              ITINERARY + PHOTO

              RIGHT:
              METADATA + VOTING ACTIVITY
          ==================================== */}

          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">

            {/* LEFT COLUMN */}
            <div className="min-w-0 space-y-4">

              {/* =================================
                  ITINERARY
              ================================= */}

              <Panel title="Itinerary">
                <div
                  className="max-h-[185px] min-h-[145px] overflow-y-auto overscroll-contain px-4 py-3.5 text-[12px] leading-[1.7] text-[#51473F]"
                  tabIndex={0}
                  aria-label="Full itinerary"
                >
                  {guideSections.length > 0 ? (
                    <ItinerarySections
                      sections={guideSections}
                    />
                  ) : (
                    <p className="text-[#96887C]">
                      No saved itinerary.
                    </p>
                  )}
                </div>
              </Panel>

              {/* =================================
                  PHOTO - FULL BOX IMAGE
              ================================= */}

              <Panel
                title="Photo"
                action={
                  photoUrl ? (
                    <a
                      href={photoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#9B6853] hover:underline"
                    >
                      Open Image
                      <ArrowUpRight size={13} />
                    </a>
                  ) : null
                }
              >

                {/* IMAGE FILLS ENTIRE PHOTO BOX */}
                <div className="h-[320px] w-full overflow-hidden bg-[#F3E9DC] sm:h-[420px]">

                  {photoUrl ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={photoUrl}
                      alt={
                        photo?.place
                          ? `Photograph of ${photo.place}`
                          : `Photo for ${sidequest.title}`
                      }
                      className="h-full w-full object-cover object-center"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-[#AA795F]">
                      <ImageIcon
                        size={27}
                        strokeWidth={1.5}
                      />

                      <span className="text-[11px]">
                        No saved photograph
                      </span>
                    </div>
                  )}
                </div>

                {/* PHOTO ATTRIBUTION */}
                {(photo?.credit ||
                  photo?.license ||
                  photoSourceUrl) && (
                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 border-t border-[#EAE0D3] px-3 py-2.5 text-[10px] leading-4 text-[#8C7E72]">

                    {photo?.credit && (
                      <span>
                        Photo: {photo.credit}
                      </span>
                    )}

                    {photo?.license && (
                      <>
                        <span>·</span>

                        {photoLicenseUrl ? (
                          <a
                            href={photoLicenseUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="underline hover:text-[#9B6853]"
                          >
                            {photo.license}
                          </a>
                        ) : (
                          <span>
                            {photo.license}
                          </span>
                        )}
                      </>
                    )}

                    {photoSourceUrl && (
                      <>
                        <span>·</span>

                        <a
                          href={photoSourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 underline hover:text-[#9B6853]"
                        >
                          Source
                          <ArrowUpRight size={11} />
                        </a>
                      </>
                    )}
                  </div>
                )}
              </Panel>
            </div>

            {/* RIGHT COLUMN */}
            <div className="min-w-0 space-y-4">

              {/* =================================
                  METADATA
              ================================= */}

              <Panel title="Metadata">
                <dl className="px-4 py-1">

                  <MetadataRow
                    label="Creator"
                    value={creatorName}
                  />

                  <MetadataRow
                    label="Created"
                    value={createdAt}
                  />

                  <MetadataRow
                    label="Visibility"
                    value={
                      published
                        ? "Published"
                        : "Unpublished"
                    }
                  />

                  <MetadataRow
                    label="AI Model"
                    value={
                      latestPrompt?.model_name ||
                      "Not recorded"
                    }
                  />

                  <MetadataRow
                    label="Sidequest ID"
                    value={sidequest.id}
                    mono
                  />

                  <MetadataRow
                    label="Creator ID"
                    value={sidequest.user_id}
                    mono
                  />
                </dl>
              </Panel>

              {/* =================================
                  VOTING ACTIVITY
              ================================= */}

              <Panel title="Voting Activity">
                <div className="p-4">

                  {/* VOTE COUNTS */}
                  <div className="grid grid-cols-3 gap-2">

                    {/* UPVOTES */}
                    <div className="min-w-0 rounded-lg border border-[#EAE0D3] bg-[#FFFCF7] p-3">
                      <div className="flex items-center gap-1.5 text-[10px] text-[#81766D]">
                        <ThumbsUp size={13} />
                        Upvotes
                      </div>

                      <p className="mt-1 text-[21px] font-bold tabular-nums">
                        {upvotes}
                      </p>
                    </div>

                    {/* DOWNVOTES */}
                    <div className="min-w-0 rounded-lg border border-[#EAE0D3] bg-[#FFFCF7] p-3">
                      <div className="flex items-center gap-1.5 text-[10px] text-[#81766D]">
                        <ThumbsDown size={13} />
                        Downvotes
                      </div>

                      <p className="mt-1 text-[21px] font-bold tabular-nums">
                        {downvotes}
                      </p>
                    </div>

                    {/* TOTAL */}
                    <div className="min-w-0 rounded-lg border border-[#EAE0D3] bg-[#FFFCF7] p-3">
                      <p className="text-[10px] text-[#81766D]">
                        Total
                      </p>

                      <p className="mt-1 text-[21px] font-bold tabular-nums">
                        {totalVotes}
                      </p>
                    </div>
                  </div>

                  {/* VOTING DISTRIBUTION */}
                  <div className="mt-4">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <p className="text-[10px] font-medium text-[#81766D]">
                        Voting Distribution
                      </p>

                      <span className="text-[10px] text-[#96887C]">
                        {totalVotes} votes
                      </span>
                    </div>

                    <div
                      className="flex h-2.5 overflow-hidden rounded-full bg-[#E8DDCC]"
                      role="img"
                      aria-label={`${upvotes} upvotes and ${downvotes} downvotes`}
                    >
                      <div
                        className="bg-[#899576]"
                        style={{
                          width: `${positivePercent}%`,
                        }}
                      />

                      <div
                        className="bg-[#C58469]"
                        style={{
                          width: `${negativePercent}%`,
                        }}
                      />
                    </div>

                    {totalVotes > 0 ? (
                      <div className="mt-2 flex justify-between gap-2 text-[10px] text-[#81766D]">
                        <span>
                          {positivePercent.toFixed(1)}% positive
                        </span>

                        <span>
                          {negativePercent.toFixed(1)}% negative
                        </span>
                      </div>
                    ) : (
                      <p className="mt-2 text-[10px] text-[#96887C]">
                        No votes recorded yet.
                      </p>
                    )}
                  </div>
                </div>
              </Panel>
            </div>
          </div>

          {/* =================================
              GENERATION INFORMATION
          ================================= */}

          <div className="mt-5 border-t border-[#EAE0D3] pt-4">
            <h3 className="mb-3 text-[12px] font-semibold text-[#352D28]">
              Generation Information
            </h3>

            <div className="space-y-2">

              {/* USER PROMPT */}
              <ExpandableSection title="User Prompt">
                <p className="whitespace-pre-wrap break-words text-[12px] leading-6 text-[#51473F]">
                  {sidequest.user_request ||
                    "No user prompt recorded."}
                </p>
              </ExpandableSection>

              {/* SYSTEM PROMPT */}
              <ExpandableSection title="System Prompt">

                {prompts.length > 0 ? (
                  <div className="space-y-4">

                    {prompts.map((item, index) => (
                      <div
                        key={`${item.created_at}-${index}`}
                        className="border-b border-[#EAE0D3] pb-4 last:border-b-0 last:pb-0"
                      >

                        {/* MODEL AND GENERATION TIME */}
                        <div className="mb-4 grid gap-3 sm:grid-cols-2">

                          <div>
                            <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#96887C]">
                              Model
                            </p>

                            <p className="mt-1 text-[12px] font-medium text-[#352D28]">
                              {item.model_name ||
                                "Not recorded"}
                            </p>
                          </div>

                          <div>
                            <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#96887C]">
                              Generated
                            </p>

                            <p className="mt-1 text-[12px] font-medium text-[#352D28]">
                              {formatDateTime(
                                item.created_at
                              )}
                            </p>
                          </div>
                        </div>

                        {/* SAVED PROMPT */}
                        <pre className="max-h-[260px] overflow-auto whitespace-pre-wrap break-words rounded-lg border border-[#EAE0D3] bg-[#FAF5EB] p-4 font-mono text-[11px] leading-[1.7] text-[#51473F]">
                          {item.prompt ||
                            "No saved system prompt."}
                        </pre>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[12px] text-[#96887C]">
                    No saved system prompt.
                  </p>
                )}
              </ExpandableSection>
            </div>
          </div>

        </section>
      </div>
    </main>
  );
}
