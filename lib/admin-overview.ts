
import "server-only";

import { createClient as createAdminClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { createClient as createSessionClient } from "@/lib/supabase-server";

// Types for our dashboard statistics.
export type AdminOverview = {
  firstName: string;
  users: number;
  sidequests: number;
  votes: number;
  upvotes: number;
  downvotes: number;
};

export async function getAdminOverview(): Promise<AdminOverview> {
  // --------------------------------------------------
  // STEP 1: Verify the signed-in Google account.
  // --------------------------------------------------

  const supabase = await createSessionClient();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    redirect("/login");
  }

  // --------------------------------------------------
  // STEP 2: Verify super-admin permission.
  // --------------------------------------------------

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("first_name, is_superadmin")
    .eq("id", user.id)
    .single();

  if (profileError || profile?.is_superadmin !== true) {
    redirect("/login?error=unauthorized");
  }

  // --------------------------------------------------
  // STEP 3: Create the server-only admin client.
  // --------------------------------------------------

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;

  if (!supabaseUrl || !secretKey) {
    throw new Error(
      "Missing Supabase admin environment variables."
    );
  }

  const admin = createAdminClient(supabaseUrl, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });

  // --------------------------------------------------
  // STEP 4: Retrieve real statistics from Supabase.
  // --------------------------------------------------

  const [
    usersResult,
    sidequestsResult,
    votesResult,
    upvotesResult,
    downvotesResult,
  ] = await Promise.all([
    // Total registered profiles.
    admin.from("profiles").select("id", {
      count: "exact",
      head: true,
    }),

    // Total generated SideQuests (published and unpublished).
    admin.from("sidequests").select("id", {
      count: "exact",
      head: true,
    }),

    // Total votes on PUBLISHED SideQuests only.
    admin
      .from("sidequest_votes")
      .select("sidequest_id, sidequests!inner(id)", {
        count: "exact",
        head: true,
      })
      .eq("sidequests.is_published", true),

    // Total upvotes on PUBLISHED SideQuests only.
    admin
      .from("sidequest_votes")
      .select("sidequest_id, sidequests!inner(id)", {
        count: "exact",
        head: true,
      })
      .eq("sidequests.is_published", true)
      .eq("vote", 1),

    // Total downvotes on PUBLISHED SideQuests only.
    admin
      .from("sidequest_votes")
      .select("sidequest_id, sidequests!inner(id)", {
        count: "exact",
        head: true,
      })
      .eq("sidequests.is_published", true)
      .eq("vote", -1),
  ]);

  // --------------------------------------------------
  // STEP 5: Check each query for errors.
  // --------------------------------------------------

  const results = [
    {
      name: "Users",
      result: usersResult,
    },
    {
      name: "Sidequests",
      result: sidequestsResult,
    },
    {
      name: "Votes",
      result: votesResult,
    },
    {
      name: "Upvotes",
      result: upvotesResult,
    },
    {
      name: "Downvotes",
      result: downvotesResult,
    },
  ];

  // Log query information in development only.
  // Do not log secret keys or user records.
  if (process.env.NODE_ENV === "development") {
    console.log(
      "ADMIN OVERVIEW QUERY RESULTS:",
      results.map(({ name, result }) => ({
        name,
        count: result.count,
        status: result.status,
        statusText: result.statusText,
        error: result.error
          ? {
              code: result.error.code,
              message: result.error.message,
              details: result.error.details,
              hint: result.error.hint,
            }
          : null,
      }))
    );
  }

  // Identify which database query failed.
  const failed = results.find(
    ({ result }) =>
      result.error !== null ||
      typeof result.count !== "number"
  );

  if (failed) {
    console.error(
      `Admin overview failed at: ${failed.name}`,
      {
        status: failed.result.status,
        error: failed.result.error,
        count: failed.result.count,
      }
    );

    throw new Error(
      "Unable to load dashboard statistics."
    );
  }

  // --------------------------------------------------
  // STEP 6: Return the statistics.
  // --------------------------------------------------

  return {
    firstName: profile.first_name || "Admin",
    users: usersResult.count!,
    sidequests: sidequestsResult.count!,
    votes: votesResult.count!,
    upvotes: upvotesResult.count!,
    downvotes: downvotesResult.count!,
  };
}
