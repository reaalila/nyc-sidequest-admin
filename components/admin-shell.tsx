
"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  UsersRound,
  Map,
  ThumbsUp,
  Bot,
  BookOpen,
  ShieldCheck,
  Route,
  ChevronDown,
  LogOut,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";

type AdminAccount = {
  name: string;
  email: string;
};

const navigation = [
  {
    label: "Overview",
    href: "/dashboard",
    icon: LayoutDashboard,
  },
  {
    label: "Users",
    href: "/users",
    icon: UsersRound,
  },
  {
    label: "Votes",
    href: "/votes",
    icon: ThumbsUp,
  },
];

const navigationGroups = [
  { key: "sidequests", label: "Sidequests", icon: Map, links: [
    { label: "Sidequests", href: "/sidequests" },
    { label: "Sidequest Requests", href: "/generation-requests" },
    { label: "Sidequest Examples", href: "/sidequest-examples" },
  ] },
  { key: "pipeline", label: "Itinerary Pipeline", icon: Route, links: [
    { label: "Itinerary Styles", href: "/itinerary-styles" },
    { label: "Itinerary Mix", href: "/itinerary-mix" },
  ] },
  { key: "llm", label: "LLM", icon: Bot, links: [
    { label: "LLM Models", href: "/llm-models" },
    { label: "LLM Providers", href: "/llm-providers" },
    { label: "LLM Prompt Chains", href: "/llm-prompt-chains" },
    { label: "LLM Responses", href: "/llm-responses" },
  ] },
  { key: "terms", label: "Terms", icon: BookOpen, links: [
    { label: "Terms", href: "/terms" },
    { label: "Term Types", href: "/term-types" },
  ] },
  { key: "whitelist", label: "Whitelist", icon: ShieldCheck, links: [
    { label: "Domains", href: "/whitelist/domains" },
    { label: "E-Mail Addresses", href: "/whitelist/email-addresses" },
  ] },
] as const;

type GroupKey = (typeof navigationGroups)[number]["key"];

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/);

  if (parts.length > 1) {
    return (
      parts[0].charAt(0) +
      parts[parts.length - 1].charAt(0)
    ).toUpperCase();
  }

  return name.slice(0, 2).toUpperCase() || "AD";
}

export default function AdminShell({
  children,
  account,
}: {
  children: React.ReactNode;
  account: AdminAccount;
}) {
  const pathname = usePathname();

  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [groupState, setGroupState] = useState<{ pathname: string; overrides: Partial<Record<GroupKey, boolean>> }>({
    pathname,
    overrides: {},
  });
  if (groupState.pathname !== pathname) {
    setGroupState({ pathname, overrides: {} });
  }

  const profileFrom =
    pathname === "/profile"
      ? "/dashboard"
      : pathname;

  return (
    <div data-admin-shell className="flex min-h-dvh bg-[#FAF5EB] text-[#26211E]">

      {/* MOBILE BACKDROP */}
      {menuOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={() => setMenuOpen(false)}
          className="fixed inset-0 z-40 bg-black/40 md:hidden"
        />
      )}

      {/* SIDEBAR */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[248px] shrink-0 flex-col bg-[#231E1B] text-[#FAF5EB] transition-[transform,width] duration-200 md:sticky md:top-0 md:h-dvh md:self-start md:translate-x-0 ${
          menuOpen
            ? "translate-x-0"
            : "-translate-x-full"
        } ${
          collapsed
            ? "md:w-[76px]"
            : "md:w-[248px]"
        }`}
      >
        {/* BRAND AND COLLAPSE BUTTON */}
        <div
          className={`flex h-[60px] shrink-0 items-center justify-between border-b border-[#443A35] px-3 ${
            collapsed
              ? "md:justify-center md:px-2"
              : ""
          }`}
        >
          {/* NYC SIDEQUEST BRAND */}
          <Link
            href="/dashboard"
            onClick={() => setMenuOpen(false)}
            title="NYC Sidequest"
            className={`flex min-w-0 items-center gap-2.5 ${
              collapsed ? "md:hidden" : ""
            }`}
          >
            <span
              aria-hidden="true"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#C58469] text-[26px] leading-none text-[#231E1B]"
            >
              ✳
            </span>

            <div className="min-w-0">
              <p className="whitespace-nowrap text-[15px] font-bold tracking-[-0.035em]">
                NYC Sidequest
              </p>

              <p className="mt-0.5 whitespace-nowrap text-[11px] font-medium text-[#C6B8AD]">
                Admin workspace
              </p>
            </div>
          </Link>

          {/* DESKTOP SIDEBAR TOGGLE */}
          <button
            type="button"
            onClick={() => setCollapsed((value) => !value)}
            aria-label={
              collapsed
                ? "Expand sidebar"
                : "Collapse sidebar"
            }
            aria-expanded={!collapsed}
            title={
              collapsed
                ? "Expand sidebar"
                : "Collapse sidebar"
            }
            className="hidden h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#C6B8AD] transition-colors duration-150 hover:bg-[#39302C] hover:text-white focus-visible:outline-2 focus-visible:outline-[#C58469] md:flex"
          >
            {collapsed ? (
              <PanelLeftOpen
                size={19}
                strokeWidth={1.8}
              />
            ) : (
              <PanelLeftClose
                size={19}
                strokeWidth={1.8}
              />
            )}
          </button>

          {/* MOBILE CLOSE BUTTON */}
          <button
            type="button"
            onClick={() => setMenuOpen(false)}
            aria-label="Close navigation"
            className="text-[#D4C7BC] md:hidden"
          >
            <X size={20} />
          </button>
        </div>

        {/* SIDEBAR NAVIGATION */}
        <nav
          aria-label="Admin navigation"
          className="flex-1 space-y-1 overflow-y-auto px-3 py-6"
        >
          <p
            className={`mb-4 px-4 text-[11px] font-semibold uppercase tracking-[0.13em] text-[#AFA095] ${
              collapsed ? "md:sr-only" : ""
            }`}
          >
            Workspace
          </p>

          {navigation.map((item) => {
            const Icon = item.icon;

            const active =
              pathname === item.href ||
              pathname.startsWith(`${item.href}/`);

            return (
              <Link
                key={item.href}
                href={item.href}
                title={item.label}
                aria-label={item.label}
                aria-current={
                  active ? "page" : undefined
                }
                onClick={() => setMenuOpen(false)}
                className={`flex items-center gap-3 rounded-lg border-l-[3px] px-4 py-3.5 text-[15px] font-medium transition-colors duration-150 ${
                  collapsed
                    ? "md:justify-center md:px-2"
                    : ""
                } ${
                  active
                    ? "border-[#C58469] bg-[#39302C] text-white"
                    : "border-transparent text-[#D4C7BC] hover:bg-[#302925] hover:text-white"
                }`}
              >
                <Icon
                  size={19}
                  strokeWidth={1.9}
                  className={`shrink-0 ${
                    active
                      ? "text-[#E1A187]"
                      : "text-[#B6A69B]"
                  }`}
                />

                <span
                  className={
                    collapsed ? "md:hidden" : ""
                  }
                >
                  {item.label}
                </span>
              </Link>
            );
          })}
          {navigationGroups.map(({ key, label, icon: Icon, links }) => {
            const groupActive = links.some(({ href }) => pathname === href || pathname.startsWith(`${href}/`));
            const open = groupState.overrides[key] ?? groupActive;
            return <div key={key} className="pt-2">
                <button
                  type="button"
                  aria-label={label}
                  title={label}
                  aria-expanded={open && !collapsed}
                  aria-controls={`admin-${key}-links`}
                  onClick={() => {
                    if (collapsed) setCollapsed(false);
                    setGroupState(({ overrides }) => ({
                      pathname,
                      overrides: { ...overrides, [key]: collapsed || !open },
                    }));
                  }}
                  className={`flex w-full items-center gap-3 rounded-lg border-l-[3px] px-4 py-3.5 text-left text-[15px] font-medium focus-visible:outline-2 focus-visible:outline-[#C58469] ${collapsed ? "md:justify-center md:px-2" : ""} ${groupActive ? "border-[#C58469] bg-[#39302C] text-white" : "border-transparent text-[#D4C7BC] hover:bg-[#302925]"}`}
                >
                  <Icon size={19} aria-hidden className={`shrink-0 ${groupActive ? "text-[#E1A187]" : "text-[#B6A69B]"}`} />
                  <span className={`flex-1 ${collapsed ? "md:hidden" : ""}`}>{label}</span>
                  <ChevronDown size={16} aria-hidden className={`${open ? "rotate-180" : ""} ${collapsed ? "md:hidden" : ""}`} />
                </button>
                <ul id={`admin-${key}-links`} hidden={!open || collapsed} className="ml-6 mt-1 space-y-1 border-l border-[#443A35] pl-2">
                  {links.map(({ label, href }) => {
                    const active = href && (pathname === href || pathname.startsWith(`${href}/`));
                    return <li key={label}>
                      <Link href={href} prefetch={false} aria-current={active ? "page" : undefined}
                        onClick={() => setMenuOpen(false)}
                        className={`block rounded-lg px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-[#C58469] ${active ? "bg-[#39302C] font-semibold text-white" : "text-[#D4C7BC] hover:bg-[#302925] hover:text-white"}`}
                      >{label}</Link>
                    </li>;
                  })}
                </ul>
            </div>;
          })}
        </nav>

        {/* SIGN OUT */}
        <div className="border-t border-[#443A35] p-3">
          <form
            action="/auth/signout"
            method="POST"
          >
            <button
              type="submit"
              title="Sign out"
              aria-label="Sign out"
              className={`flex w-full cursor-pointer items-center gap-3 rounded-lg px-4 py-3 text-[14px] font-medium text-[#D4C7BC] transition-colors duration-150 hover:bg-[#302925] hover:text-white ${
                collapsed
                  ? "md:justify-center md:px-2"
                  : ""
              }`}
            >
              <LogOut
                size={18}
                strokeWidth={1.8}
                className="shrink-0"
              />

              <span
                className={
                  collapsed ? "md:hidden" : ""
                }
              >
                Sign out
              </span>
            </button>
          </form>
        </div>
      </aside>

      {/* MAIN WORKSPACE */}
      <div className="flex min-w-0 flex-1 flex-col">

        {/* COMPACT TOP BAR */}
        <header className="sticky top-0 z-30 flex h-[60px] shrink-0 items-center justify-between bg-[#FAF5EB] px-5 sm:px-8">

          {/* MOBILE MENU BUTTON */}
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Open navigation"
            aria-expanded={menuOpen}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[#5A4C43] transition-colors hover:bg-[#F0E6DA] md:hidden"
          >
            <Menu size={21} />
          </button>

          {/* SMALLER PROFILE AVATAR */}
          <Link
            href={`/profile?from=${encodeURIComponent(
              profileFrom
            )}`}
            aria-label={`View profile for ${account.name}`}
            title="My profile"
            className={`ml-auto flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full bg-[#352B26] text-[12px] font-bold text-[#FFF9F1] ring-2 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#C58469] ${
              pathname === "/profile"
                ? "ring-[#C58469]"
                : "ring-[#E9D8CA] hover:ring-[#C58469]"
            }`}
          >
            {getInitials(account.name)}
          </Link>
        </header>

        {/* CURRENT ADMIN PAGE */}
        <div className="min-w-0 flex-1">
          {children}
        </div>
      </div>
    </div>
  );
}
