
import Link from "next/link";
import {
  ArrowUpRight,
  Map,
  UsersRound,
  ThumbsUp,
} from "lucide-react";

import { requireSuperAdmin } from "@/lib/admin-access";
import { getAdminOverview } from "@/lib/admin-overview";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  await requireSuperAdmin();

  const stats = await getAdminOverview();

  const total = stats.upvotes + stats.downvotes;

  const positivePercentage =
    total > 0 ? (stats.upvotes / total) * 100 : 0;

  const negativePercentage =
    total > 0 ? (stats.downvotes / total) * 100 : 0;

  return (
    <main className="min-h-full bg-[#FAF5EB] px-4 pb-8 pt-0 text-[#26211E] sm:px-6 lg:px-8">

      {/* MAIN DASHBOARD CONTAINER */}
      <div className="mx-auto w-full max-w-6xl rounded-[24px] border border-[#E7D9CA] bg-[#F8F0E5] p-5 sm:p-6 lg:p-7">

        {/* OVERVIEW HEADER */}
        <header className="mb-6">
          <h1 className="text-[30px] font-bold tracking-[-0.045em] sm:text-[34px]">
            Overview
          </h1>

          <p className="mt-1.5 text-[14px] text-[#81766D]">
            Key stats and activity at a glance.
          </p>
        </header>

        {/* DASHBOARD GRID */}
        <div className="grid items-stretch gap-4 lg:grid-cols-[1.05fr_0.95fr]">

          {/* LEFT: PLATFORM STATISTICS */}
          <section
            aria-label="Platform statistics"
            className="grid gap-4 sm:grid-cols-2"
          >

            {/* TOTAL SIDEQUESTS */}
            <Link
              href="/sidequests"
              className="group flex min-h-[190px] flex-col justify-between rounded-[20px] border border-[#E6D9C9] bg-[#F3E7D7] p-6 transition-colors duration-150 hover:border-[#C58469] sm:col-span-2"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[15px] font-semibold">
                    Total Sidequests
                  </p>

                  <p className="mt-1 text-[13px] text-[#81766D]">
                    Published and unpublished itineraries
                  </p>
                </div>

                <Map
                  size={22}
                  strokeWidth={1.8}
                  className="shrink-0 text-[#AA795F]"
                />
              </div>

              <div className="flex items-end justify-between gap-4">
                <p className="text-[53px] font-bold leading-none tracking-[-0.065em] tabular-nums">
                  {stats.sidequests.toLocaleString("en-US")}
                </p>

                <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#9B6853]">
                  View Sidequests

                  <ArrowUpRight
                    size={16}
                    className="transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                  />
                </div>
              </div>
            </Link>

            {/* USERS */}
            <Link
              href="/users"
              className="group flex min-h-[154px] flex-col justify-between rounded-[20px] border border-[#E9E1D6] bg-[#FFFCF7] p-5 transition-colors duration-150 hover:border-[#C58469]"
            >
              <div className="flex items-start justify-between gap-3">
                <p className="text-[15px] font-semibold">
                  Users
                </p>

                <UsersRound
                  size={20}
                  strokeWidth={1.8}
                  className="shrink-0 text-[#9C8A7C]"
                />
              </div>

              <div>
                <p className="text-[38px] font-bold leading-none tracking-[-0.055em] tabular-nums">
                  {stats.users.toLocaleString("en-US")}
                </p>

                <p className="mt-3 text-[12px] text-[#81766D]">
                  Registered profiles
                </p>
              </div>
            </Link>

            {/* TOTAL VOTES */}
            <Link
              href="/votes"
              className="group flex min-h-[154px] flex-col justify-between rounded-[20px] border border-[#E9E1D6] bg-[#FFFCF7] p-5 transition-colors duration-150 hover:border-[#C58469]"
            >
              <div className="flex items-start justify-between gap-3">
                <p className="text-[15px] font-semibold">
                  Total Votes
                </p>

                <ThumbsUp
                  size={20}
                  strokeWidth={1.8}
                  className="shrink-0 text-[#9C8A7C]"
                />
              </div>

              <div>
                <p className="text-[38px] font-bold leading-none tracking-[-0.055em] tabular-nums">
                  {stats.votes.toLocaleString("en-US")}
                </p>

                <p className="mt-3 text-[12px] text-[#81766D]">
                  Votes on published SideQuests
                </p>
              </div>
            </Link>
          </section>

          {/* RIGHT: COMMUNITY FEEDBACK */}
          <section className="flex flex-col rounded-[20px] border border-[#E9E1D6] bg-[#FFFCF7] p-6">

            {/* PANEL HEADER */}
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-[19px] font-bold tracking-[-0.035em]">
                  Community feedback
                </h2>

                <p className="mt-1.5 text-[13px] leading-5 text-[#81766D]">
                  How users respond to published itineraries.
                </p>
              </div>

              <ThumbsUp
                size={21}
                strokeWidth={1.8}
                className="shrink-0 text-[#AA795F]"
              />
            </div>

            {/* UPVOTES AND DOWNVOTES */}
            <div className="mt-7 grid grid-cols-2 gap-3">

              {/* UPVOTES */}
              <Link
                href="/votes?type=upvotes"
                className="group rounded-xl border border-transparent bg-[#F5EEE5] p-4 transition-colors duration-150 hover:border-[#D8B49F] hover:bg-[#EFE1D2] focus-visible:outline-2 focus-visible:outline-[#C58469]"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[13px] text-[#70665E]">
                    Upvotes
                  </p>

                  <ArrowUpRight
                    size={15}
                    className="text-[#9B6853] opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                  />
                </div>

                <p className="mt-3 text-[32px] font-bold tracking-[-0.055em] tabular-nums">
                  {stats.upvotes.toLocaleString("en-US")}
                </p>

                <p className="mt-2 text-[12px] font-semibold text-[#A66D54]">
                  {positivePercentage.toFixed(1)}%
                </p>
              </Link>

              {/* DOWNVOTES */}
              <Link
                href="/votes?type=downvotes"
                className="group rounded-xl border border-transparent bg-[#F5EEE5] p-4 transition-colors duration-150 hover:border-[#D8B49F] hover:bg-[#EFE1D2] focus-visible:outline-2 focus-visible:outline-[#C58469]"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[13px] text-[#70665E]">
                    Downvotes
                  </p>

                  <ArrowUpRight
                    size={15}
                    className="text-[#9B6853] opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                  />
                </div>

                <p className="mt-3 text-[32px] font-bold tracking-[-0.055em] tabular-nums">
                  {stats.downvotes.toLocaleString("en-US")}
                </p>

                <p className="mt-2 text-[12px] font-semibold text-[#8D8178]">
                  {negativePercentage.toFixed(1)}%
                </p>
              </Link>
            </div>

            {/* VOTING DISTRIBUTION */}
            <div className="mt-auto pt-7">
              <div className="mb-3 flex items-center justify-between gap-3">
                <p className="text-[13px] font-semibold">
                  Voting distribution
                </p>

                <span className="text-[12px] text-[#81766D]">
                  {total.toLocaleString("en-US")} votes
                </span>
              </div>

              {/* DISTRIBUTION BAR */}
              <div
                className="flex h-[12px] overflow-hidden rounded-full bg-[#E8E0D7]"
                role="img"
                aria-label={`${stats.upvotes} upvotes and ${stats.downvotes} downvotes`}
              >
                {total > 0 && (
                  <>
                    <div
                      className="h-full bg-[#C58469]"
                      style={{
                        width: `${positivePercentage}%`,
                      }}
                    />

                    <div
                      className="h-full bg-[#B8ADA3]"
                      style={{
                        width: `${negativePercentage}%`,
                      }}
                    />
                  </>
                )}
              </div>

              {/* POSITIVE / NEGATIVE LEGEND */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-4 text-[12px] text-[#81766D]">
                <div className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 rounded-full bg-[#C58469]"
                  />
                  <span>Positive</span>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 rounded-full bg-[#B8ADA3]"
                  />
                  <span>Negative</span>
                </div>
              </div>

              {/* VIEW VOTING ACTIVITY */}
              <Link
                href="/votes"
                className="mt-7 inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#9B6853] hover:underline"
              >
                View voting activity
                <ArrowUpRight size={16} />
              </Link>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
