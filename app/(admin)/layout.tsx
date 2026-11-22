import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { Plus_Jakarta_Sans } from "next/font/google";
import { createClient } from "@/lib/supabase-server";
import AdminShell from "@/components/admin-shell";

export const dynamic = "force-dynamic";

const adminFont = Plus_Jakarta_Sans({
  subsets: ["latin"],
  display: "swap",
});

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const supabase = await createClient();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    redirect("/login");
  }

  const { data: profile, error: profileError } =
    await supabase
      .from("profiles")
      .select("first_name, last_name, is_superadmin")
      .eq("id", user.id)
      .single();

  if (profileError || profile?.is_superadmin !== true) {
    redirect("/login?error=unauthorized");
  }

  const displayName =
    [profile.first_name, profile.last_name]
      .filter(Boolean)
      .join(" ") ||
    user.email?.split("@")[0] ||
    "Administrator";

  return (
    <div className={adminFont.className}>
      <AdminShell
        account={{
          name: displayName,
          email: user.email ?? "",
        }}
      >
        {children}
      </AdminShell>
    </div>
  );
}
