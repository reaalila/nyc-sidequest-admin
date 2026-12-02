import "server-only";

import {
  createClient as createAdminClient,
  type SupabaseClient,
} from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { createClient as createSessionClient } from "@/lib/supabase-server";

export async function requireSuperAdmin() {
  const sessionClient = await createSessionClient();

  const {
    data: { user },
    error: userError,
  } = await sessionClient.auth.getUser();

  if (userError || !user) {
    redirect("/login");
  }

  const { data: profile, error: profileError } =
    await sessionClient
      .from("profiles")
      .select("is_superadmin")
      .eq("id", user.id)
      .single();

  if (profileError || profile?.is_superadmin !== true) {
    redirect("/login?error=unauthorized");
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;

  if (!url || !key) {
    throw new Error("Missing Supabase server configuration.");
  }

  const admin = createAdminClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  return admin;
}

// API-specific authorization.
// Returns an HTTP response instead of redirecting to Login.
type AdminApiAccess =
  | { authorized: true; admin: SupabaseClient; userId: string }
  | { authorized: false; response: NextResponse };

export async function getSuperAdminApiAccess(): Promise<AdminApiAccess> {
  const sessionClient = await createSessionClient();

  const {
    data: { user },
    error: userError,
  } = await sessionClient.auth.getUser();

  if (userError || !user) {
    return {
      authorized: false,
      response: NextResponse.json(
        { error: "Please sign in to continue." },
        { status: 401 }
      ),
    };
  }

  const { data: profile, error: profileError } =
    await sessionClient
      .from("profiles")
      .select("is_superadmin")
      .eq("id", user.id)
      .maybeSingle();

  if (profileError) {
    console.error("Admin role verification failed:", profileError);

    return {
      authorized: false,
      response: NextResponse.json(
        { error: "Could not verify administrator permissions." },
        { status: 500 }
      ),
    };
  }

  if (profile?.is_superadmin !== true) {
    return {
      authorized: false,
      response: NextResponse.json(
        { error: "Super Admin access is required." },
        { status: 403 }
      ),
    };
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;

  if (!url || !key) {
    throw new Error("Missing Supabase server configuration.");
  }

  const admin = createAdminClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  return { authorized: true, admin, userId: user.id };
}
