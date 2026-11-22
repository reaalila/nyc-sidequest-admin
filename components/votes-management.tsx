"use client";

/* eslint-disable @next/next/no-img-element */

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  Map,
  Search,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";

export type VoteRecord = {
  sidequestId: string;
  sidequestTitle: string;
  sidequestPreview: string;
  photoUrl: string | null;
  photoPlace: string | null;
  photoCredit: string | null;
  hasSidequest: boolean;
  userId: string;
  voterName: string;
  vote: number;
  createdAt: string | null;
};

type SearchField = "all" | "itinerary" | "voter" | "id";
type VoteFilter = "all" | "upvotes" | "downvotes";
type SortOrder =
  | "newest"
  | "oldest"
  | "title-asc"
  | "title-desc"
  | "voter-asc"
  | "voter-desc";
type PageSize = "5" | "10" | "20";

type SelectOption = {
  value: string;
  label: string;
};

function FilterSelect({
  label,
  value,
  onChange,
  options,
  className = "",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  className?: string;
}) {
  return (
    <div className={`relative ${className}`}>
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 w-full cursor-pointer appearance-none rounded-xl border border-[#DED2C5] bg-[#FFFCF7] px-3.5 pr-9 text-[13px] font-medium text-[#352D28] outline-none transition-colors hover:border-[#C58469] focus:border-[#C58469] focus-visible:ring-2 focus-visible:ring-[#C58469]/20"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden="true"
        size={15}
        strokeWidth={1.8}
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#81766D]"
      />
    </div>
  );
}

// Match the custom sorting menu used by Sidequest Management.
function DateCreatedDropdown({
  value,
  onChange,
}: {
  value: SortOrder;
  onChange: (value: SortOrder) => void;
}) {
  const [open, setOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutsideClick(event: PointerEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("pointerdown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("pointerdown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const options: { value: SortOrder; label: string }[] = [
    { value: "newest", label: "Date Created (Newest)" },
    { value: "oldest", label: "Date Created (Oldest)" },
    { value: "title-asc", label: "Itinerary (A–Z)" },
    { value: "title-desc", label: "Itinerary (Z–A)" },
    { value: "voter-asc", label: "Voter (A–Z)" },
    { value: "voter-desc", label: "Voter (Z–A)" },
  ];

  return (
    <div ref={dropdownRef} className="relative w-full md:w-[160px] md:shrink-0">
      <button
        type="button"
        aria-label="Sort voting records"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className={`flex h-10 w-full cursor-pointer items-center justify-between rounded-xl border bg-[#FFFCF7] px-3.5 text-[13px] font-medium transition-colors ${
          open
            ? "border-[#C58469]"
            : "border-[#DED2C5] hover:border-[#C58469]"
        }`}
      >
        <span>Date Created</span>
        <ChevronDown
          size={15}
          strokeWidth={1.8}
          className={`text-[#81766D] transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Sort options"
          className="absolute right-0 top-full z-30 mt-2 w-full min-w-[215px] rounded-xl border border-[#E6D9C9] bg-[#FFFCF7] p-1 shadow-[0_12px_28px_rgba(38,33,30,0.12)]"
        >
          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              role="menuitemradio"
              aria-checked={value === option.value}
              onClick={() => {
                onChange(option.value);
                setOpen(false);
              }}
              className={`flex w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2.5 text-left text-[12px] transition-colors hover:bg-[#F3E7D7] ${
                value === option.value
                  ? "bg-[#F3E7D7] font-semibold text-[#9B6853]"
                  : "text-[#352D28]"
              }`}
            >
              <span>{option.label}</span>
              {value === option.value && (
                <Check size={14} className="shrink-0" />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function formatDate(value: string | null) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not recorded";

  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function formatTime(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZoneName: "short",
  }).format(date);
}

function getDateValue(value: string | null) {
  if (!value) return 0;
  const timestamp = new Date(value).getTime();
  return Number.isNaN(timestamp) ? 0 : timestamp;
}

// Match the thumbnail handling in Sidequest Management.
function safeImageUrl(value: string | null) {
  if (!value) return null;
  if (value.startsWith("/") && !value.startsWith("//")) {
    return value;
  }
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

function SidequestImage({ record }: { record: VoteRecord }) {
  const imageUrl = safeImageUrl(record.photoUrl);

  return (
    <div className="flex h-[44px] w-[56px] shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#F3E7D7] text-[#AA795F]">
      {imageUrl ? (
        <img
          src={imageUrl}
          alt={
            record.photoPlace
              ? `Photo of ${record.photoPlace}`
              : `Photo for ${record.sidequestTitle}`
          }
          title={record.photoCredit ? `Photo: ${record.photoCredit}` : undefined}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover"
        />
      ) : (
        <div
          role="img"
          aria-label="No saved image"
          className="flex h-full w-full flex-col items-center justify-center gap-1"
        >
          <Map size={19} strokeWidth={1.6} aria-hidden="true" />
          <span className="text-[9px] font-medium">No photo</span>
        </div>
      )}
    </div>
  );
}

function VoteBadge({ vote }: { vote: number }) {
  if (vote === 1) {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#E1EAD4] px-3 py-1.5 text-[11px] font-semibold text-[#536942]">
        <ThumbsUp size={12} strokeWidth={1.9} aria-hidden="true" />
        Upvote
      </span>
    );
  }

  if (vote === -1) {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#F7DED2] px-3 py-1.5 text-[11px] font-semibold text-[#A75D46]">
        <ThumbsDown size={12} strokeWidth={1.9} aria-hidden="true" />
        Downvote
      </span>
    );
  }

  return (
    <span className="rounded-full bg-[#F1ECE5] px-3 py-1.5 text-[11px] font-semibold text-[#74695F]">
      Other ({vote})
    </span>
  );
}

export default function VotesManagement({
  records,
  limitedResults = false,
}: {
  records: VoteRecord[];
  limitedResults?: boolean;
}) {
  const [searchField, setSearchField] = useState<SearchField>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [voteFilter, setVoteFilter] = useState<VoteFilter>("all");
  const [sortBy, setSortBy] = useState<SortOrder>("newest");
  const [perPage, setPerPage] = useState<PageSize>("5");
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return records
      .filter((record) => {
        const values: Record<SearchField, string> = {
          all: `${record.sidequestTitle} ${record.sidequestPreview} ${record.voterName} ${record.sidequestId} ${record.userId}`,
          itinerary: `${record.sidequestTitle} ${record.sidequestPreview}`,
          voter: record.voterName,
          id: `${record.sidequestId} ${record.userId}`,
        };

        const matchesSearch =
          !query || values[searchField].toLowerCase().includes(query);
        const matchesVote =
          voteFilter === "all" ||
          (voteFilter === "upvotes" && record.vote === 1) ||
          (voteFilter === "downvotes" && record.vote === -1);

        return matchesSearch && matchesVote;
      })
      .sort((a, b) => {
        switch (sortBy) {
          case "title-asc":
            return a.sidequestTitle.localeCompare(b.sidequestTitle);
          case "title-desc":
            return b.sidequestTitle.localeCompare(a.sidequestTitle);
          case "voter-asc":
            return a.voterName.localeCompare(b.voterName);
          case "voter-desc":
            return b.voterName.localeCompare(a.voterName);
          case "oldest":
            return getDateValue(a.createdAt) - getDateValue(b.createdAt);
          case "newest":
          default:
            return getDateValue(b.createdAt) - getDateValue(a.createdAt);
        }
      });
  }, [records, searchField, searchQuery, voteFilter, sortBy]);

  const pageSize = Number(perPage);
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const startIndex = (currentPage - 1) * pageSize;
  const visible = filtered.slice(startIndex, startIndex + pageSize);
  const firstItem = filtered.length > 0 ? startIndex + 1 : 0;
  const lastItem = Math.min(startIndex + visible.length, filtered.length);

  return (
    <main className="min-h-full bg-[#FAF5EB] px-4 pb-6 pt-0 text-[#26211E] sm:px-6 lg:px-8">
      <section className="mx-auto w-full max-w-6xl rounded-[24px] border border-[#E7D9CA] bg-[#F8F0E5] p-5 sm:p-6 lg:p-7">
        {/* HEADER */}
        <header className="mb-6">
          <h1 className="text-[30px] font-bold tracking-[-0.045em] sm:text-[34px]">
            Votes Management
          </h1>
          <p className="mt-1.5 text-[14px] text-[#81766D]">
            Search, filter, and review community voting activity.
          </p>
        </header>

        {/* SEARCH ROW */}
        <div className="flex flex-col gap-3 md:flex-row">
          <FilterSelect
            label="Search field"
            value={searchField}
            onChange={(value) => {
              setSearchField(value as SearchField);
              setPage(1);
            }}
            className="w-full md:w-[145px] md:shrink-0"
            options={[
              { value: "all", label: "All Fields" },
              { value: "itinerary", label: "Itinerary" },
              { value: "voter", label: "Voter" },
              { value: "id", label: "ID" },
            ]}
          />
          <div className="relative min-w-0 flex-1">
            <Search
              aria-hidden="true"
              size={17}
              strokeWidth={1.8}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#9C8A7C]"
            />
            <input
              type="search"
              aria-label="Search votes"
              placeholder="Search sidequests..."
              value={searchQuery}
              onChange={(event) => {
                setSearchQuery(event.target.value);
                setPage(1);
              }}
              className="h-10 w-full rounded-xl border border-[#DED2C5] bg-[#FFFCF7] pl-10 pr-4 text-[13px] text-[#26211E] outline-none transition-colors placeholder:text-[#A69A90] hover:border-[#C58469] focus:border-[#C58469] focus-visible:ring-2 focus-visible:ring-[#C58469]/20"
            />
          </div>
          <DateCreatedDropdown
            value={sortBy}
            onChange={(value) => {
              setSortBy(value);
              setPage(1);
            }}
          />
        </div>

        {/* FILTERS + PAGE SIZE */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <FilterSelect
              label="Vote type"
              value={voteFilter}
              onChange={(value) => {
                setVoteFilter(value as VoteFilter);
                setPage(1);
              }}
              className="w-[145px]"
              options={[
                { value: "all", label: "All Votes" },
                { value: "upvotes", label: "Upvotes" },
                { value: "downvotes", label: "Downvotes" },
              ]}
            />
          </div>
          <FilterSelect
            label="Items per page"
            value={perPage}
            onChange={(value) => {
              setPerPage(value as PageSize);
              setPage(1);
            }}
            className="w-[135px]"
            options={[
              { value: "5", label: "5 per page" },
              { value: "10", label: "10 per page" },
              { value: "20", label: "20 per page" },
            ]}
          />
        </div>

        {/* RESULTS */}
        <div className="mb-3 mt-6 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[12px] font-semibold text-[#70665E]">
            {filtered.length} matching vote{filtered.length === 1 ? "" : "s"}
          </p>
          <span className="text-[11px] text-[#96887C]">
            Votes on published SideQuests
          </span>
        </div>

        {/* COMPACT SCROLLABLE TABLE */}
        <div className="overflow-hidden rounded-[18px] border border-[#E6D9C9] bg-[#FFFCF7]">
          <div className="max-h-[440px] overflow-auto">
            <table className="w-full min-w-[1000px] border-collapse text-left">
              <thead className="sticky top-0 z-10 bg-[#F3E7D7]">
                <tr className="border-b border-[#E6D9C9]">
                  <th scope="col" className="w-[11%] px-4 py-3 text-[12px] font-semibold">ID</th>
                  <th scope="col" className="w-[8%] px-4 py-3 text-[12px] font-semibold">Image</th>
                  <th scope="col" className="w-[33%] px-4 py-3 text-[12px] font-semibold">Itinerary</th>
                  <th scope="col" className="w-[19%] px-4 py-3 text-[12px] font-semibold">Voter</th>
                  <th scope="col" className="w-[13%] px-4 py-3 text-[12px] font-semibold">Vote</th>
                  <th scope="col" className="w-[16%] px-4 py-3 text-[12px] font-semibold">Date</th>
                </tr>
              </thead>
              <tbody>
                {visible.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-12 text-center text-[12px] text-[#81766D]">
                      No votes match your search or filters.
                    </td>
                  </tr>
                ) : (
                  visible.map((record) => (
                    <tr
                      key={`${record.sidequestId}-${record.userId}`}
                      className="border-b border-[#E9E1D6] transition-colors last:border-b-0 hover:bg-[#FAF5EB]"
                    >
                      {/* SIDEQUEST ID: matches Sidequest Management */}
                      <td className="px-4 py-3 align-middle">
                        {record.hasSidequest ? (
                          <Link
                            href={`/sidequests/${record.sidequestId}`}
                            title={record.sidequestId}
                            className="font-mono text-[10px] text-[#81766D] hover:text-[#9B6853]"
                          >
                            {record.sidequestId.slice(0, 8)}…
                          </Link>
                        ) : (
                          <span title={record.sidequestId} className="font-mono text-[10px] text-[#81766D]">
                            {record.sidequestId.slice(0, 8)}…
                          </span>
                        )}
                      </td>

                      {/* IMAGE: same 56x44 thumbnail as Sidequest Management */}
                      <td className="px-4 py-3 align-middle">
                        {record.hasSidequest ? (
                          <Link
                            href={`/sidequests/${record.sidequestId}`}
                            aria-label={`View ${record.sidequestTitle}`}
                            className="inline-flex rounded-lg focus-visible:outline-2 focus-visible:outline-[#C58469]"
                          >
                            <SidequestImage record={record} />
                          </Link>
                        ) : (
                          <SidequestImage record={record} />
                        )}
                      </td>

                      {/* ITINERARY: linked title and saved guide preview */}
                      <td className="px-4 py-3 align-middle">
                        <div className="min-w-0">
                          {record.hasSidequest ? (
                            <Link
                              href={`/sidequests/${record.sidequestId}`}
                              className="inline-flex max-w-full items-center gap-1.5 text-[12px] font-semibold text-[#26211E] hover:text-[#9B6853]"
                            >
                              <span className="line-clamp-1">{record.sidequestTitle}</span>
                              <ArrowUpRight size={13} className="shrink-0 text-[#AA795F]" aria-hidden="true" />
                            </Link>
                          ) : (
                            <span className="text-[12px] font-semibold text-[#8C7E72]">
                              {record.sidequestTitle}
                            </span>
                          )}
                          {record.sidequestPreview && (
                            <p className="mt-1 line-clamp-2 text-[11px] leading-[16px] text-[#81766D]">
                              {record.sidequestPreview}
                            </p>
                          )}
                        </div>
                      </td>

                      {/* VOTER: unchanged */}
                      <td className="px-4 py-3.5 align-middle">
                        <p className="text-[12px] font-medium text-[#70665E]">{record.voterName}</p>
                        <p title={record.userId} className="mt-1 font-mono text-[10px] text-[#96887C]">
                          ID: {record.userId.slice(0, 8)}…
                        </p>
                      </td>
                      {/* VOTE: unchanged */}
                      <td className="px-4 py-3.5 align-middle">
                        <VoteBadge vote={record.vote} />
                      </td>
                      {/* DATE: unchanged */}
                      <td className="whitespace-nowrap px-4 py-3.5 align-middle">
                        <p className="text-[12px] font-medium text-[#70665E]">{formatDate(record.createdAt)}</p>
                        <p className="mt-1 text-[10px] text-[#96887C]">{formatTime(record.createdAt)}</p>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* PAGINATION */}
        <footer className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[11px] text-[#81766D]">
            Showing {firstItem}–{lastItem} of {filtered.length} votes
          </p>
          {totalPages > 1 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentPage === 1}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                aria-label="Previous page"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#DED2C5] bg-[#FFFCF7] transition-colors hover:border-[#C58469] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ArrowLeft size={15} />
              </button>
              <span className="min-w-[82px] text-center text-[11px] font-medium tabular-nums text-[#70665E]">
                Page {currentPage} of {totalPages}
              </span>
              <button
                type="button"
                disabled={currentPage === totalPages}
                onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
                aria-label="Next page"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#DED2C5] bg-[#FFFCF7] transition-colors hover:border-[#C58469] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ArrowRight size={15} />
              </button>
            </div>
          )}
        </footer>
        {limitedResults && (
          <p className="mt-3 text-[10px] text-[#96887C]">
            This view loads up to 1,000 records from each source table.
          </p>
        )}
      </section>
    </main>
  );
}
