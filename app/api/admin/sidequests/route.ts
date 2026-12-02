import { NextResponse } from "next/server";
import { validatePhoto } from "@/lib/admin-wikimedia-photo";
import { getSuperAdminApiAccess } from "@/lib/admin-access";
import {
  GenerationObservability,
  OBSERVABILITY_HEADER,
} from "@/lib/generation-observability";

import { activeItineraryMixEnabled, itineraryMixPreviewEnabled } from "@/lib/configured-itinerary";

export const dynamic = "force-dynamic";

// Create a NEW, unpublished AI-generated Sidequest.
// This API never publishes content automatically.
export async function POST(request: Request) {
  try {
    const access = await getSuperAdminApiAccess();

    if (!access.authorized) {
      return access.response;
    }

    const { admin, userId } = access;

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
    const outputId = draft.outputId;
    const validOutputId = typeof outputId === "string" &&
      /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(outputId);

    if (draft.candidateMode === true) {
      const activeCandidate = draft.activeCandidate === true;
      if (!(activeCandidate ? activeItineraryMixEnabled() : itineraryMixPreviewEnabled())) {
        return NextResponse.json({ error: "Candidate saving is unavailable." }, { status: 404 });
      }
      if (!validOutputId || !title || title.length > 200 || !guide || guide.length > 60000) {
        return NextResponse.json({ error: "This candidate edit is invalid." }, { status: 400 });
      }
      const photo = validatePhoto(draft.photo);
      if (draft.photo != null && !photo) return NextResponse.json({ error: "The selected photo has invalid attribution.", code: "invalid_photo_attribution" }, { status: 400 });
      const { data, error } = await admin.rpc(activeCandidate ? "save_admin_active_sidequest_candidate" : "save_sidequest_preview_candidate", {
        candidate_id: outputId, actor_id: userId, edited_title: title, edited_guide: guide, cover_photo: photo,
      }).single().overrideTypes<{ sidequest_id: string; is_published: boolean; has_photo: boolean }, { merge: false }>();
      if (error || !data) {
        if (error?.code === "P0002") return NextResponse.json({ error: "This candidate is unavailable for saving." }, { status: 404 });
        return NextResponse.json({ error: "The candidate could not be saved." }, { status: 503 });
      }
      if (data.is_published !== false) return NextResponse.json({ error: "This candidate is already linked to a published Sidequest." }, { status: 409 });
      return NextResponse.json({ id: data.sidequest_id, isPublished: false, hasPhoto: data.has_photo }, { status: 201 });
    }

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
          error: "The selected photo has invalid attribution. Try photo search again or save without a photo.",
          code: "invalid_photo_attribution",
        },
        { status: 400 }
      );
    }

    // The photo is optional if Wikimedia has no suitable result.
    const { data: sidequest, error: saveError } = await admin
      .from("sidequests")
      .insert({
        user_id: userId,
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
        user_id: userId,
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

    // The legacy save is already complete. An observability failure must not
    // turn a successful save into an error or overwrite an existing link.
    let linkIncomplete = false;
    if (validOutputId) {
      const trace = new GenerationObservability(admin);
      linkIncomplete = !await trace.linkOutput(outputId, sidequest.id, userId, userRequest);
    } else if (outputId !== undefined) {
      console.error("SideQuest observability incomplete", { operation: "validate draft output ID" });
      linkIncomplete = true;
    }

    return NextResponse.json(
      {
        id: sidequest.id,
        isPublished: false,
        hasPhoto: Boolean(photo),
      },
      {
        status: 201,
        headers: linkIncomplete ? { [OBSERVABILITY_HEADER]: "incomplete" } : undefined,
      }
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
