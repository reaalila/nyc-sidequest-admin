import { requireSuperAdmin } from "@/lib/admin-access";
import VotesManagement, {
  type VoteRecord,
} from "@/components/votes-management";

export const dynamic = "force-dynamic";

// Extract the saved photo fields used by Sidequest Management.
type SavedPhoto = {
  url: string;
  place: string | null;
  credit: string | null;
};

function getSavedPhoto(value: unknown): SavedPhoto | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  const photo = value as Record<string, unknown>;
  if (typeof photo.url !== "string") {
    return null;
  }

  return {
    url: photo.url,
    place: typeof photo.place === "string" ? photo.place : null,
    credit: typeof photo.credit === "string" ? photo.credit : null,
  };
}

// Use the same itinerary-preview logic as the Sidequest Management page.
function getItineraryPreview(guide: string, request: string): string {
  const sections = guide
    .split(/\n\s*\n/)
    .map((section) => section.trim())
    .filter(Boolean);

  const tagline = sections[0] ?? "";
  const firstStop = sections.find((section) => /^\d+[.)]\s+/m.test(section));
  const firstPlace = firstStop
    ?.split("\n")[0]
    ?.replace(/^\d+[.)]\s+/, "")
    .trim();

  if (tagline && firstPlace) {
    return `${tagline} · Starts at ${firstPlace}`;
  }

  return tagline || firstPlace || request;
}

export default async function VotesPage() {
  // Keep every vote query behind the super-admin authorization check.
  const admin = await requireSuperAdmin();

  // Match the Overview dashboard: show votes only for currently published SideQuests.
  // Historical votes linked to unpublished SideQuests remain stored in Supabase.
  const [votesResult, sidequestsResult, profilesResult] = await Promise.all([
    admin
      .from("sidequest_votes")
      .select("sidequest_id, user_id, vote, created_at, sidequests!inner(id)")
      .eq("sidequests.is_published", true)
      .order("created_at", { ascending: false })
      .range(0, 999),

    // Load the same Sidequest fields used for titles, previews, and photos.
    admin
      .from("sidequests")
      .select("id, title, user_request, generated_guide, photo")
      .eq("is_published", true)
      .range(0, 999),

    admin
      .from("profiles")
      .select("id, first_name, last_name")
      .range(0, 999),
  ]);

  if (
    votesResult.error ||
    sidequestsResult.error ||
    profilesResult.error
  ) {
    console.error("Votes Management query failed:", {
      votes: votesResult.error?.message,
      sidequests: sidequestsResult.error?.message,
      profiles: profilesResult.error?.message,
    });

    throw new Error("Unable to load voting records.");
  }

  const votes = votesResult.data ?? [];
  const sidequests = sidequestsResult.data ?? [];
  const profiles = profilesResult.data ?? [];

  const sidequestById = new Map(sidequests.map((item) => [item.id, item]));

  const voterNames = new Map<string, string>();
  for (const profile of profiles) {
    const fullName = [profile.first_name, profile.last_name]
      .filter(Boolean)
      .join(" ")
      .trim();

    voterNames.set(profile.id, fullName || "Unnamed User");
  }

  const records: VoteRecord[] = votes.map((vote) => {
    const sidequest = sidequestById.get(vote.sidequest_id);
    const photo = getSavedPhoto(sidequest?.photo);
    const guide =
      typeof sidequest?.generated_guide === "string"
        ? sidequest.generated_guide
        : "";
    const request = sidequest?.user_request ?? "";

    return {
      sidequestId: vote.sidequest_id,
      sidequestTitle: sidequest?.title || (sidequest ? "Untitled Sidequest" : "Unavailable Sidequest"),
      sidequestPreview: sidequest ? getItineraryPreview(guide, request) : "",
      photoUrl: photo?.url ?? null,
      photoPlace: photo?.place ?? null,
      photoCredit: photo?.credit ?? null,
      hasSidequest: Boolean(sidequest),
      userId: vote.user_id,
      voterName: voterNames.get(vote.user_id) ?? "Unknown User",
      vote: vote.vote,
      createdAt: vote.created_at,
    };
  });

  return (
    <VotesManagement
      records={records}
      limitedResults={
        votes.length === 1000 ||
        sidequests.length === 1000 ||
        profiles.length === 1000
      }
    />
  );
}
