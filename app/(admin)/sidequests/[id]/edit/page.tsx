
import "server-only";

import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@supabase/supabase-js";

import {
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  ImageIcon,
  Save,
} from "lucide-react";

import { requireSuperAdmin } from "@/lib/admin-access";
import DeleteSidequestDialog from "@/components/delete-sidequest-dialog";

export const dynamic = "force-dynamic";

// --------------------------------------------
// TYPES
// --------------------------------------------

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    error?: string | string[];
  }>;
};

type SavedPhoto = {
  url: string;
  place: string | null;
  credit: string | null;
  license: string | null;
  sourceUrl: string | null;
  licenseUrl: string | null;
};

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const inputClass =
  "w-full min-w-0 rounded-xl border border-[#DED2C5] " +
  "bg-[#FFFCF7] px-3.5 py-2.5 text-[13px] " +
  "leading-6 text-[#352D28] outline-none " +
  "placeholder:text-[#B1A397] " +
  "transition-colors focus:border-[#C58469] " +
  "focus:ring-2 focus:ring-[#C58469]/15";

const labelClass =
  "mb-2 block text-[12px] font-semibold text-[#352D28]";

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

// Server-side client used only after verifying
// the current user is a super administrator.
function getWriteClient() {
  const supabaseUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL;

  const secretKey =
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !secretKey) {
    throw new Error(
      "Missing server-side Supabase configuration."
    );
  }

  return createClient(supabaseUrl, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

// --------------------------------------------
// SAVE SIDEQUEST
// --------------------------------------------

async function saveSidequest(formData: FormData) {
  "use server";

  // Check authorization on every update.
  await requireSuperAdmin();

  const id = formData.get("sidequestId");

  if (
    typeof id !== "string" ||
    !uuidPattern.test(id)
  ) {
    notFound();
  }

  const title = String(
    formData.get("title") ?? ""
  ).trim();

  const userRequest = String(
    formData.get("user_request") ?? ""
  ).trim();

  const generatedGuide = String(
    formData.get("generated_guide") ?? ""
  ).trim();

  const status = String(
    formData.get("is_published") ?? ""
  );

  // Validate input before writing.
  if (
    !title ||
    title.length > 200 ||
    userRequest.length > 5000 ||
    !generatedGuide ||
    generatedGuide.length > 60000 ||
    !["true", "false"].includes(status)
  ) {
    redirect(
      `/sidequests/${id}/edit?error=validation`
    );
  }

  const admin = getWriteClient();

  const { data, error } = await admin
    .from("sidequests")
    .update({
      title,
      user_request: userRequest,
      generated_guide: generatedGuide,
      is_published: status === "true",
    })
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    console.error(
      "Unable to save Sidequest:",
      error?.message ?? "Record not found"
    );

    redirect(
      `/sidequests/${id}/edit?error=save`
    );
  }

  // Refresh related admin pages.
  revalidatePath("/sidequests");
  revalidatePath(`/sidequests/${id}`);
  revalidatePath(`/sidequests/${id}/edit`);
  revalidatePath("/dashboard");

  redirect(`/sidequests/${id}`);
}

// --------------------------------------------
// DELETE SIDEQUEST
// --------------------------------------------

async function deleteSidequest(formData: FormData) {
  "use server";

  // Deletion requires super-admin authorization.
  await requireSuperAdmin();

  const id = formData.get("sidequestId");

  if (
    typeof id !== "string" ||
    !uuidPattern.test(id)
  ) {
    notFound();
  }

  // Submitted by the confirmation dialog.
  const confirmation =
    formData.get("confirmDelete");

  if (confirmation !== "DELETE") {
    redirect(
      `/sidequests/${id}/edit?error=delete-confirmation`
    );
  }

  const admin = getWriteClient();

  const { data, error } = await admin
    .from("sidequests")
    .delete()
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    console.error(
      "Unable to delete Sidequest:",
      error?.message ?? "Record not found"
    );

    redirect(
      `/sidequests/${id}/edit?error=delete`
    );
  }

  // Refresh pages that depend on Sidequest data.
  revalidatePath("/sidequests");
  revalidatePath(`/sidequests/${id}`);
  revalidatePath("/dashboard");
  revalidatePath("/users");
  revalidatePath("/votes");

  // Return to the management page after deletion.
  redirect("/sidequests");
}

// --------------------------------------------
// EDIT SIDEQUEST PAGE
// --------------------------------------------

export default async function EditSidequestPage({
  params,
  searchParams,
}: PageProps) {
  const admin = await requireSuperAdmin();

  const { id } = await params;
  const query = await searchParams;

  if (!uuidPattern.test(id)) {
    notFound();
  }

  // ------------------------------------------
  // FETCH SIDEQUEST
  // ------------------------------------------

  const { data: sidequest, error } = await admin
    .from("sidequests")
    .select(
      "id, title, user_request, generated_guide, is_published, created_at, photo"
    )
    .eq("id", id)
    .maybeSingle();

  if (error) {
    console.error(
      "Unable to load Sidequest editor:",
      error.message
    );

    throw new Error(
      "Unable to load Sidequest for editing."
    );
  }

  if (!sidequest) {
    notFound();
  }

  // ------------------------------------------
  // PREPARE DISPLAY DATA
  // ------------------------------------------

  const photo = getSavedPhoto(sidequest.photo);

  const photoUrl = safeUrl(
    photo?.url ?? null
  );

  const sourceUrl = safeUrl(
    photo?.sourceUrl ?? null
  );

  const licenseUrl = safeUrl(
    photo?.licenseUrl ?? null
  );

  const published =
    sidequest.is_published === true;

  const createdAt = formatDateTime(
    sidequest.created_at
  );

  const errorCode =
    typeof query.error === "string"
      ? query.error
      : "";

  const errorMessage =
    errorCode === "validation"
      ? "Please enter a valid title and itinerary."
      : errorCode === "save"
        ? "Your changes could not be saved. Please try again."
        : errorCode === "delete"
          ? "This Sidequest could not be deleted. Please try again."
          : errorCode === "delete-confirmation"
            ? "Deletion could not be confirmed. Please try again."
            : null;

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
              Edit Sidequest
            </h1>

            <p className="mt-1.5 text-[13px] text-[#81766D]">
              Update itinerary content and publication status.
            </p>
          </div>

          <Link
            href={`/sidequests/${id}`}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#DED2C5] bg-[#FFFCF7] px-3 text-[12px] font-medium text-[#352D28] transition-colors hover:border-[#C58469]"
          >
            <ArrowLeft size={14} />
            Back to Details
          </Link>
        </header>

        {/* EDITOR CARD */}
        <section className="rounded-[18px] border border-[#E6D9C9] bg-[#FFFCF7] p-4 sm:p-5">

          {/* RECORD INFORMATION */}
          <div className="mb-5 border-b border-[#EAE0D3] pb-4">

            <div className="mb-2.5 flex flex-wrap items-center gap-2.5">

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
                <CalendarDays size={12} />
                Created {createdAt}
              </span>
            </div>

            <h2 className="break-words text-[20px] font-bold tracking-[-0.025em] text-[#26211E] sm:text-[23px]">
              {sidequest.title ||
                "Untitled Sidequest"}
            </h2>

            <p className="mt-1.5 break-all font-mono text-[10px] text-[#96887C]">
              ID: {sidequest.id}
            </p>
          </div>

          {/* ERROR MESSAGE */}
          {errorMessage && (
            <div
              role="alert"
              className="mb-5 rounded-xl border border-[#DAB7A5] bg-[#FFF2E9] px-4 py-3 text-[12px] text-[#995C44]"
            >
              {errorMessage}
            </div>
          )}

          {/* =====================================
              EDIT FORM
          ===================================== */}

          <form
            id="sidequest-edit-form"
            action={saveSidequest}
          >
            <input
              type="hidden"
              name="sidequestId"
              value={sidequest.id}
            />

            <div className="grid items-stretch gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,0.85fr)]">

              {/* LEFT COLUMN */}
              <div className="flex min-w-0 flex-col gap-4">

                {/* SIDEQUEST TITLE */}
                <div>
                  <label
                    htmlFor="sidequest-title"
                    className={labelClass}
                  >
                    Sidequest Title
                  </label>

                  <input
                    id="sidequest-title"
                    name="title"
                    type="text"
                    required
                    maxLength={200}
                    defaultValue={
                      sidequest.title ?? ""
                    }
                    className={inputClass}
                  />
                </div>

                {/* USER PROMPT */}
                <div>
                  <label
                    htmlFor="sidequest-request"
                    className={labelClass}
                  >
                    User Prompt
                  </label>

                  <textarea
                    id="sidequest-request"
                    name="user_request"
                    defaultValue={
                      sidequest.user_request ?? ""
                    }
                    rows={3}
                    maxLength={5000}
                    className={`${inputClass} min-h-[90px] max-h-[150px] resize-y`}
                  />
                </div>

                {/* EXPANDED ITINERARY */}
                <div className="flex min-h-0 flex-1 flex-col">

                  <label
                    htmlFor="sidequest-guide"
                    className={labelClass}
                  >
                    Itinerary
                  </label>

                  <textarea
                    id="sidequest-guide"
                    name="generated_guide"
                    required
                    maxLength={60000}
                    defaultValue={
                      sidequest.generated_guide ?? ""
                    }
                    rows={16}
                    className={`${inputClass} min-h-[380px] flex-1 resize-y overflow-y-auto whitespace-pre-wrap font-sans leading-[1.65] lg:min-h-[425px]`}
                  />
                </div>
              </div>

              {/* RIGHT COLUMN */}
              <div className="flex min-w-0 flex-col gap-4">

                {/* PHOTO PREVIEW */}
                <section className="overflow-hidden rounded-xl border border-[#E6D9C9] bg-[#FAF5EB]">

                  <div className="flex items-center justify-between gap-3 border-b border-[#EAE0D3] px-4 py-3">

                    <h3 className="text-[12px] font-semibold text-[#352D28]">
                      Photo
                    </h3>

                    {photoUrl && (
                      <a
                        href={photoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#9B6853] hover:underline"
                      >
                        Open Image
                        <ArrowUpRight size={13} />
                      </a>
                    )}
                  </div>

                  {/* PHOTO FILLS PREVIEW BOX */}
                  <div className="h-[280px] w-full overflow-hidden bg-[#EFE2D1] sm:h-[330px] lg:h-[460px]">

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
                    sourceUrl) && (
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 border-t border-[#EAE0D3] px-3 py-2.5 text-[10px] leading-4 text-[#8C7E72]">

                      {photo?.credit && (
                        <span>
                          Photo: {photo.credit}
                        </span>
                      )}

                      {photo?.license && (
                        <>
                          <span>·</span>

                          {licenseUrl ? (
                            <a
                              href={licenseUrl}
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

                      {sourceUrl && (
                        <>
                          <span>·</span>

                          <a
                            href={sourceUrl}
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
                </section>

                {/* PUBLICATION STATUS */}
                <section className="rounded-xl border border-[#E6D9C9] bg-[#FAF5EB] p-4 lg:mt-auto">

                  <label
                    htmlFor="publication-status"
                    className={labelClass}
                  >
                    Publication Status
                  </label>

                  <select
                    id="publication-status"
                    name="is_published"
                    defaultValue={
                      published ? "true" : "false"
                    }
                    className={`${inputClass} cursor-pointer`}
                  >
                    <option value="false">
                      Unpublished
                    </option>

                    <option value="true">
                      Published
                    </option>
                  </select>
                </section>
              </div>
            </div>
          </form>

          {/* =====================================
              FOOTER ACTIONS
          ===================================== */}

          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[#EAE0D3] pt-5">

            {/* DELETE BUTTON OPENS MODAL */}
            <DeleteSidequestDialog
              sidequestId={sidequest.id}
              sidequestTitle={
                sidequest.title ||
                "Untitled Sidequest"
              }
              deleteAction={deleteSidequest}
            />

            {/* CANCEL + SAVE */}
            <div className="flex flex-wrap items-center gap-2.5">

              <Link
                href={`/sidequests/${id}`}
                className="inline-flex h-10 items-center justify-center rounded-xl border border-[#DED2C5] bg-[#FFFCF7] px-5 text-[12px] font-medium text-[#352D28] transition-colors hover:border-[#C58469]"
              >
                Cancel
              </Link>

              <button
                type="submit"
                form="sidequest-edit-form"
                className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#352B26] px-5 text-[12px] font-semibold text-[#FFFCF7] transition-colors hover:bg-[#57433A]"
              >
                <Save size={15} />
                Save Changes
              </button>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
