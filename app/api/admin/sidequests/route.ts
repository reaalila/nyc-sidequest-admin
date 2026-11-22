import { NextResponse } from "next/server";
import { getSuperAdminApiAccess } from "@/lib/admin-access";
import { createClient } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

type SavedPhoto = {
  place: string;
  url: string;
  credit: string;
  license: string;
  sourceUrl: string;
  licenseUrl: string | null;
};

function validatePhoto(value: unknown): SavedPhoto | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  const photo = value as Record<string, unknown>;
  const fields = ["place", "url", "credit", "license", "sourceUrl"] as const;

  if (
    fields.some(
      (field) =>
        typeof photo[field] !== "string" ||
        (photo[field] as string).trim().length === 0 ||
        (photo[field] as string).length > 600
    )
  ) {
    return null;
  }

  try {
    const imageUrl = new URL(photo.url as string);
    const sourceUrl = new URL(photo.sourceUrl as string);

    if (
      imageUrl.protocol !== "https:" ||
      imageUrl.hostname !== "upload.wikimedia.org" ||
      sourceUrl.protocol !== "https:" ||
      sourceUrl.hostname !== "commons.wikimedia.org"
    ) {
      return null;
    }

    const licenseUrl =
      typeof photo.licenseUrl === "string" && photo.licenseUrl
        ? new URL(photo.licenseUrl)
        : null;

    if (licenseUrl && licenseUrl.protocol !== "https:") {
      return null;
    }

    return {
      place: (photo.place as string).trim(),
      url: imageUrl.href,
      credit: (photo.credit as string).trim(),
      license: (photo.license as string).trim(),
      sourceUrl: sourceUrl.href,
      licenseUrl: licenseUrl?.href ?? null,
    };
  } catch {
    return null;
  }
}

// Create a NEW, unpublished AI-generated Sidequest.
// This API never publishes content automatically.
export async function POST(request: Request) {
  try {
    const access = await getSuperAdminApiAccess();

    if (!access.authorized) {
      return access.response;
    }

    const admin = access.admin;

    const session = await createClient();
    const {
      data: { user },
      error: authError,
    } = await session.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Your session expired. Please sign in again." },
        { status: 401 }
      );
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid request." },
        { status: 400 }
      );
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { error: "Invalid draft." },
        { status: 400 }
      );
    }

    const draft = body as Record<string, unknown>;

    const title =
      typeof draft.title === "string" ? draft.title.trim() : "";

    const guide =
      typeof draft.guide === "string" ? draft.guide.trim() : "";

    const userRequest =
      typeof draft.userRequest === "string"
        ? draft.userRequest.trim()
        : "";

    const prompt =
      typeof draft.prompt === "string" ? draft.prompt : "";

    const modelName = draft.modelName;

    if (
      title.length < 1 ||
      title.length > 200 ||
      guide.length < 1 ||
      guide.length > 60000 ||
      userRequest.length < 10 ||
      userRequest.length > 500 ||
      prompt.length < 100 ||
      prompt.length > 50000 ||
      modelName !== "gemini-3.5-flash-lite"
    ) {
      return NextResponse.json(
        { error: "This draft is invalid. Please generate it again." },
        { status: 400 }
      );
    }

    const photo = validatePhoto(draft.photo);

    if (draft.photo != null && !photo) {
      return NextResponse.json(
        {
          error:
            "The selected photo has invalid attribution. Regenerate or retry photo search.",
        },
        { status: 400 }
      );
    }

    // The photo is optional if Wikimedia has no suitable result.
    const { data: sidequest, error: saveError } = await admin
      .from("sidequests")
      .insert({
        user_id: user.id,
        user_request: userRequest,
        title,
        generated_guide: guide,
        is_published: false,
        photo,
      })
      .select("id, is_published")
      .single();

    if (saveError || !sidequest) {
      console.error("Admin Sidequest insert error:", saveError);

      return NextResponse.json(
        {
          error:
            "Sidequest was not saved. Check the admin terminal for the database error.",
        },
        { status: 500 }
      );
    }

    if (sidequest.is_published !== false) {
      console.error(
        "Inserted Sidequest is unexpectedly published:",
        sidequest.id
      );

      await admin
        .from("sidequests")
        .delete()
        .eq("id", sidequest.id);

      return NextResponse.json(
        {
          error: "Could not verify unpublished status. No draft was kept.",
        },
        { status: 500 }
      );
    }

    const { error: promptError } = await admin
      .from("sidequest_generation_prompts")
      .insert({
        sidequest_id: sidequest.id,
        user_id: user.id,
        prompt,
        model_name: modelName,
      });

    if (promptError) {
      console.error(
        "Admin generation prompt insert error:",
        promptError
      );

      const { error: rollbackError } = await admin
        .from("sidequests")
        .delete()
        .eq("id", sidequest.id);

      if (rollbackError) {
        console.error("Rollback failed:", rollbackError);
      }

      return NextResponse.json(
        {
          error:
            "Could not save the generation prompt. Check the admin terminal.",
        },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        id: sidequest.id,
        isPublished: false,
        hasPhoto: Boolean(photo),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Admin Sidequest creation error:", error);

    return NextResponse.json(
      {
        error:
          "Could not create this Sidequest. Check the admin terminal.",
      },
      { status: 500 }
    );
  }
}
