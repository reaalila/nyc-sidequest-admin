import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowLeft,
  Mail,
  ShieldCheck,
} from "lucide-react";

import { createClient } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

// --------------------------------------------
// SEARCH PARAMETERS
// --------------------------------------------

type ProfileSearchParams = {
  from?: string | string[];
};

// --------------------------------------------
// BACK BUTTON DESTINATION
// --------------------------------------------

function getBackDestination(value: string | undefined) {
  const requestedFrom = value ?? "/dashboard";

  const allowedPages: Record<string, string> = {
    "/dashboard": "Back to Overview",
    "/users": "Back to Users",
    "/sidequests": "Back to Sidequests",
    "/votes": "Back to Votes",
  };

  // Accept known admin pages.
  if (allowedPages[requestedFrom]) {
    return {
      href: requestedFrom,
      label: allowedPages[requestedFrom],
    };
  }

  // Also support individual Sidequest detail pages.
  const isSidequestDetail =
    /^\/sidequests\/[0-9a-f-]{36}$/.test(requestedFrom);

  if (isSidequestDetail) {
    return {
      href: requestedFrom,
      label: "Back to Sidequest details",
    };
  }

  // Fallback for direct visits to /profile.
  return {
    href: "/dashboard",
    label: "Back to Overview",
  };
}

// --------------------------------------------
// DATE FORMATTING
// --------------------------------------------

function formatDate(value: string | null) {
  if (!value) {
    return "Not recorded";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not recorded";
  }

  return date.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "America/New_York",
  });
}

// --------------------------------------------
// PROFILE PAGE
// --------------------------------------------

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<ProfileSearchParams>;
}) {
  const params = await searchParams;

  const from =
    typeof params.from === "string"
      ? params.from
      : undefined;

  const backDestination = getBackDestination(from);

  // ------------------------------------------
  // VERIFY SIGNED-IN USER
  // ------------------------------------------

  const supabase = await createClient();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    redirect("/login");
  }

  // ------------------------------------------
  // VERIFY SUPER ADMIN ACCESS
  // ------------------------------------------

  const { data: profile, error: profileError } =
    await supabase
      .from("profiles")
      .select(
        "first_name, last_name, created_at, is_superadmin"
      )
      .eq("id", user.id)
      .single();

  if (profileError || profile?.is_superadmin !== true) {
    redirect("/login?error=unauthorized");
  }

  // ------------------------------------------
  // ACCOUNT INFORMATION
  // ------------------------------------------

  const fullName =
    [profile.first_name, profile.last_name]
      .filter(Boolean)
      .join(" ")
      .trim() || "Administrator";

  const initials =
    fullName
      .split(/\s+/)
      .map((part) => part.charAt(0))
      .slice(0, 2)
      .join("")
      .toUpperCase() || "AD";

  const email = user.email ?? "Not available";

  const joinedDate = formatDate(profile.created_at);

  // ------------------------------------------
  // RENDER PROFILE PAGE
  // ------------------------------------------

  return (
    <main className="min-h-full bg-[#FAF5EB] px-5 py-8 text-[#26211E] sm:px-8 lg:py-10">
      <div className="mx-auto max-w-4xl">

        {/* DYNAMIC BACK LINK */}
        <Link
          href={backDestination.href}
          className="mb-8 inline-flex items-center gap-2 text-[13px] font-medium text-[#9B6853] transition-colors hover:text-[#754832] hover:underline"
        >
          <ArrowLeft size={16} />
          {backDestination.label}
        </Link>

        {/* PAGE HEADER */}
        <header className="mb-7">
          <h1 className="text-[30px] font-bold tracking-[-0.045em] sm:text-[34px]">
            My profile
          </h1>

          <p className="mt-1.5 text-[14px] text-[#81766D]">
            Your account information and access details.
          </p>
        </header>

        {/* PROFILE CARD */}
        <section className="overflow-hidden rounded-[20px] border border-[#E6D9C9] bg-[#FFFCF7]">

          {/* PROFILE IDENTITY */}
          <div className="flex flex-wrap items-center gap-5 border-b border-[#E9E1D6] p-6 sm:p-8">

            {/* AVATAR */}
            <div className="flex h-[68px] w-[68px] shrink-0 items-center justify-center rounded-full bg-[#352B26] text-[22px] font-semibold text-[#FFFCF7]">
              {initials}
            </div>

            {/* NAME AND EMAIL */}
            <div className="min-w-0">
              <h2 className="text-[23px] font-bold tracking-[-0.04em]">
                {fullName}
              </h2>

              <p className="mt-1 break-all text-[14px] text-[#81766D]">
                {email}
              </p>

              {/* ADMIN BADGE */}
              <span className="mt-3 inline-flex items-center gap-2 rounded-full bg-[#F3E7D7] px-3 py-1.5 text-[12px] font-semibold text-[#98644E]">
                <ShieldCheck size={15} />
                Super Admin
              </span>
            </div>
          </div>

          {/* ACCOUNT DETAILS */}
          <div className="p-6 sm:p-8">
            <h3 className="mb-6 text-[17px] font-bold">
              Account details
            </h3>

            <div className="grid gap-6 sm:grid-cols-2">

              {/* FULL NAME */}
              <div>
                <p className="mb-2 text-[12px] font-medium text-[#8D7F73]">
                  Full name
                </p>

                <p className="text-[15px] font-semibold">
                  {fullName}
                </p>
              </div>

              {/* EMAIL */}
              <div>
                <p className="mb-2 text-[12px] font-medium text-[#8D7F73]">
                  Email address
                </p>

                <p className="flex items-center gap-2 break-all text-[15px] font-semibold">
                  <Mail
                    size={16}
                    className="shrink-0 text-[#B17D66]"
                  />

                  {email}
                </p>
              </div>

              {/* ACCOUNT ROLE */}
              <div>
                <p className="mb-2 text-[12px] font-medium text-[#8D7F73]">
                  Account role
                </p>

                <p className="text-[15px] font-semibold">
                  Super Admin
                </p>
              </div>

              {/* PROFILE CREATED */}
              <div>
                <p className="mb-2 text-[12px] font-medium text-[#8D7F73]">
                  Profile created
                </p>

                <p className="text-[15px] font-semibold">
                  {joinedDate}
                </p>
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
