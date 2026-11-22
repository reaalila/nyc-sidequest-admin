
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase-server";

export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const code = request.nextUrl.searchParams.get("code");

  // Step 1: Check that Google returned an authorization code.
  if (!code) {
    return NextResponse.redirect(
      new URL("/login?error=callback", origin)
    );
  }

  const supabase = await createClient();

  // Step 2: Exchange the code for a Supabase session.
  const { error: sessionError } =
    await supabase.auth.exchangeCodeForSession(code);

  if (sessionError) {
    console.error("OAuth error:", sessionError.message);

    return NextResponse.redirect(
      new URL("/login?error=callback", origin)
    );
  }

  // Step 3: Verify the authenticated user.
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return NextResponse.redirect(
      new URL("/login?error=session", origin)
    );
  }

  // Step 4: Check whether the user is an administrator.
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("is_superadmin")
    .eq("id", user.id)
    .single();

  // Step 5: Deny access if the user is not an administrator.
  if (profileError || profile?.is_superadmin !== true) {
    await supabase.auth.signOut();

    return NextResponse.redirect(
      new URL("/login?error=unauthorized", origin)
    );
  }

  // Step 6: Redirect authorized administrators to the dashboard.
  return NextResponse.redirect(
    new URL("/dashboard", origin)
  );
}
