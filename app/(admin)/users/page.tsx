
import "server-only";

import { createClient } from "@supabase/supabase-js";
import { requireSuperAdmin } from "@/lib/admin-access";
import UsersManagement, {
  type UserRow,
} from "@/components/users-management";

export const dynamic = "force-dynamic";

type ProfileRecord = {
  id: string;
  first_name: string | null;
  last_name: string | null;
  created_at: string | null;
  is_superadmin: boolean;
};

type ActivityRecord = {
  user_id: string;
};

export default async function UsersPage() {
  await requireSuperAdmin();

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

  const secretKey =
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !secretKey) {
    throw new Error(
      "Supabase administrator environment variables are missing."
    );
  }

  // Privileged client: server-side only.
  const admin = createClient(supabaseUrl, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  const [
    profilesResult,
    sidequestsResult,
    votesResult,
    authUsersResult,
  ] = await Promise.all([
    admin
      .from("profiles")
      .select(
        "id, first_name, last_name, created_at, is_superadmin"
      ),

    admin
      .from("sidequests")
      .select("user_id"),

    admin
      .from("sidequest_votes")
      .select("user_id"),

    admin.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    }),
  ]);

  if (profilesResult.error) {
    throw new Error(
      `Unable to load profiles: ${profilesResult.error.message}`
    );
  }

  if (sidequestsResult.error) {
    throw new Error(
      `Unable to load Sidequests: ${sidequestsResult.error.message}`
    );
  }

  if (votesResult.error) {
    throw new Error(
      `Unable to load votes: ${votesResult.error.message}`
    );
  }

  if (authUsersResult.error) {
    throw new Error(
      `Unable to load authentication users: ${authUsersResult.error.message}`
    );
  }

  const profiles = (profilesResult.data ??
    []) as ProfileRecord[];

  const sidequests = (sidequestsResult.data ??
    []) as ActivityRecord[];

  const votes = (votesResult.data ??
    []) as ActivityRecord[];

  const authUsers = new Map(
    authUsersResult.data.users.map((user) => [
      user.id,
      user,
    ])
  );

  // Count Sidequests created per user.
  const sidequestCounts = new Map<string, number>();

  for (const sidequest of sidequests) {
    sidequestCounts.set(
      sidequest.user_id,
      (sidequestCounts.get(sidequest.user_id) ?? 0) + 1
    );
  }

  // Count votes per user.
  const voteCounts = new Map<string, number>();

  for (const vote of votes) {
    voteCounts.set(
      vote.user_id,
      (voteCounts.get(vote.user_id) ?? 0) + 1
    );
  }

  const users: UserRow[] = profiles.map((profile) => {
    const authUser = authUsers.get(profile.id);

    const profileName = [
      profile.first_name,
      profile.last_name,
    ]
      .filter(Boolean)
      .join(" ")
      .trim();

    const metadataName =
      typeof authUser?.user_metadata?.full_name === "string"
        ? authUser.user_metadata.full_name
        : "";

    return {
      id: profile.id,

      name:
        profileName ||
        metadataName ||
        "Unnamed user",

      email: authUser?.email ?? "Not available",

      createdAt: profile.created_at,

      isSuperAdmin: profile.is_superadmin === true,

      sidequestsCreated:
        sidequestCounts.get(profile.id) ?? 0,

      votesCast:
        voteCounts.get(profile.id) ?? 0,

      lastSignInAt:
        authUser?.last_sign_in_at ?? null,
    };
  });

  return <UsersManagement users={users} />;
}
