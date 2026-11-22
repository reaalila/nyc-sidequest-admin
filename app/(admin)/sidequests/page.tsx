
import { requireSuperAdmin } from "@/lib/admin-access";

import SidequestsManagement, {
  type SidequestRow,
} from "@/components/sidequests-management";

export const dynamic = "force-dynamic";

// --------------------------------------------
// TYPES
// --------------------------------------------

type SavedPhoto = {
  url?: string;
  place?: string;
  credit?: string;
  license?: string;
  sourceUrl?: string;
};

// --------------------------------------------
// HELPERS
// --------------------------------------------

// Extract saved photo information from Supabase.
function getSavedPhoto(
  value: unknown
): SavedPhoto | null {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value)
  ) {
    return null;
  }

  const photo = value as Record<
    string,
    unknown
  >;

  if (typeof photo.url !== "string") {
    return null;
  }

  return {
    url: photo.url,

    place:
      typeof photo.place === "string"
        ? photo.place
        : undefined,

    credit:
      typeof photo.credit === "string"
        ? photo.credit
        : undefined,

    license:
      typeof photo.license === "string"
        ? photo.license
        : undefined,

    sourceUrl:
      typeof photo.sourceUrl === "string"
        ? photo.sourceUrl
        : undefined,
  };
}

// Extract a short preview from the saved itinerary.
function getItineraryPreview(
  guide: string,
  request: string
) {
  const sections = guide
    .split(/\n\s*\n/)
    .map((section) => section.trim())
    .filter(Boolean);

  const tagline = sections[0] ?? "";

  const firstStop = sections.find((section) =>
    /^\d+[.)]\s+/m.test(section)
  );

  const firstPlace = firstStop
    ?.split("\n")[0]
    ?.replace(/^\d+[.)]\s+/, "")
    .trim();

  if (tagline && firstPlace) {
    return `${tagline} · Starts at ${firstPlace}`;
  }

  return tagline || firstPlace || request;
}

// --------------------------------------------
// SIDEQUEST MANAGEMENT PAGE
// --------------------------------------------

export default async function SidequestsPage() {
  // Restrict access to authorized administrators.
  const admin = await requireSuperAdmin();

  // Retrieve actual saved Sidequests from Supabase.
  const sidequestsResult = await admin
    .from("sidequests")
    .select(
      "id, title, user_request, generated_guide, user_id, is_published, created_at, photo"
    )
    .order("created_at", {
      ascending: false,
    })
    .range(0, 999);

  if (sidequestsResult.error) {
    console.error(
      "Sidequest Management query error:",
      sidequestsResult.error.message
    );

    throw new Error(
      "Unable to load Sidequest Management."
    );
  }

  const sidequests = sidequestsResult.data ?? [];

  // ------------------------------------------
  // LOAD CREATOR INFORMATION
  // ------------------------------------------

  const userIds = [
    ...new Set(
      sidequests
        .map((item) => item.user_id)
        .filter(
          (id): id is string =>
            typeof id === "string" &&
            id.length > 0
        )
    ),
  ];

  const profilesResult =
    userIds.length > 0
      ? await admin
          .from("profiles")
          .select(
            "id, first_name, last_name"
          )
          .in("id", userIds)
      : null;

  if (profilesResult?.error) {
    console.error(
      "Unable to load creator profiles:",
      profilesResult.error.message
    );

    throw new Error(
      "Unable to load Sidequest creators."
    );
  }

  const creatorNames = new Map<
    string,
    string
  >();

  for (const profile of profilesResult?.data ?? []) {
    const fullName = [
      profile.first_name,
      profile.last_name,
    ]
      .filter(Boolean)
      .join(" ")
      .trim();

    creatorNames.set(
      profile.id,
      fullName || "Unnamed user"
    );
  }

  // ------------------------------------------
  // PREPARE DATA FOR MANAGEMENT COMPONENT
  // ------------------------------------------

  const rows: SidequestRow[] = sidequests.map(
    (item) => {
      const photo = getSavedPhoto(
        item.photo
      );

      const guide =
        typeof item.generated_guide === "string"
          ? item.generated_guide
          : "";

      const request =
        item.user_request ?? "";

      return {
        id: item.id,

        title:
          item.title ||
          "Untitled Sidequest",

        preview: getItineraryPreview(
          guide,
          request
        ),

        request,

        creator:
          creatorNames.get(item.user_id) ||
          "Unknown creator",

        createdAt:
          item.created_at,

        isPublished:
          item.is_published === true,

        photoUrl:
          photo?.url ?? null,

        photoPlace:
          photo?.place ?? null,

        photoCredit:
          photo?.credit ?? null,

        photoLicense:
          photo?.license ?? null,

        photoSourceUrl:
          photo?.sourceUrl ?? null,
      };
    }
  );

  // ------------------------------------------
  // RENDER SIDEQUEST MANAGEMENT
  // ------------------------------------------

  return (
    <SidequestsManagement
      sidequests={rows}
    />
  );
}
