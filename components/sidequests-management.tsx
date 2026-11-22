"use client";

/* eslint-disable @next/next/no-img-element */

import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import Link from "next/link";

import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  Grid2X2,
  List,
  Map,
  Search,
  Sparkles,
} from "lucide-react";

// --------------------------------------------
// TYPES
// --------------------------------------------

export type SidequestRow = {
  id: string;
  title: string;
  preview: string;
  request: string;
  creator: string;
  createdAt: string | null;
  isPublished: boolean;
  photoUrl: string | null;
  photoPlace: string | null;
  photoCredit: string | null;
  photoLicense: string | null;
  photoSourceUrl: string | null;
};

type ViewMode = "table" | "mosaic";

type SortMode =
  | "newest"
  | "oldest"
  | "title-asc"
  | "title-desc"
  | "creator-asc"
  | "creator-desc";

type SelectOption = {
  value: string;
  label: string;
};

// --------------------------------------------
// DATE HELPERS
// --------------------------------------------

function getDateValue(value: string | null) {
  if (!value) return 0;

  const timestamp = new Date(value).getTime();

  return Number.isNaN(timestamp) ? 0 : timestamp;
}

function formatDate(value: string | null) {
  if (!value) return "Not recorded";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not recorded";
  }

  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function formatTime(value: string | null) {
  if (!value) return "Not recorded";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not recorded";
  }

  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZoneName: "short",
  }).format(date);
}

// --------------------------------------------
// IMAGE URL HELPER
// --------------------------------------------

function safeImageUrl(value: string | null) {
  if (!value) return null;

  if (
    value.startsWith("/") &&
    !value.startsWith("//")
  ) {
    return value;
  }

  try {
    const url = new URL(value);

    return ["http:", "https:"].includes(url.protocol)
      ? url.href
      : null;
  } catch {
    return null;
  }
}

// --------------------------------------------
// STANDARD FILTER SELECT
// --------------------------------------------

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
        onChange={(event) =>
          onChange(event.target.value)
        }
        className="h-10 w-full cursor-pointer appearance-none rounded-xl border border-[#DED2C5] bg-[#FFFCF7] px-3.5 pr-9 text-[13px] font-medium text-[#352D28] outline-none transition-colors hover:border-[#C58469] focus:border-[#C58469]"
      >
        {options.map((option) => (
          <option
            key={option.value}
            value={option.value}
          >
            {option.label}
          </option>
        ))}
      </select>

      <ChevronDown
        size={15}
        strokeWidth={1.8}
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#81766D]"
      />
    </div>
  );
}

// --------------------------------------------
// SORTING DROPDOWN
// --------------------------------------------

function DateCreatedDropdown({
  value,
  onChange,
}: {
  value: SortMode;
  onChange: (value: SortMode) => void;
}) {
  const [open, setOpen] = useState(false);

  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutsideClick(event: PointerEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(
          event.target as Node
        )
      ) {
        setOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener(
      "pointerdown",
      handleOutsideClick
    );

    document.addEventListener(
      "keydown",
      handleEscape
    );

    return () => {
      document.removeEventListener(
        "pointerdown",
        handleOutsideClick
      );

      document.removeEventListener(
        "keydown",
        handleEscape
      );
    };
  }, []);

  const options: {
    value: SortMode;
    label: string;
  }[] = [
    {
      value: "newest",
      label: "Date Created (Newest)",
    },
    {
      value: "oldest",
      label: "Date Created (Oldest)",
    },
    {
      value: "title-asc",
      label: "Itinerary (A–Z)",
    },
    {
      value: "title-desc",
      label: "Itinerary (Z–A)",
    },
    {
      value: "creator-asc",
      label: "Creator (A–Z)",
    },
    {
      value: "creator-desc",
      label: "Creator (Z–A)",
    },
  ];

  return (
    <div
      ref={dropdownRef}
      className="relative w-full md:w-[160px] md:shrink-0"
    >
      <button
        type="button"
        aria-label="Sort Sidequests"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() =>
          setOpen((current) => !current)
        }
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
              aria-checked={
                value === option.value
              }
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
                <Check
                  size={14}
                  className="shrink-0"
                />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// --------------------------------------------
// SIDEQUEST IMAGE
// --------------------------------------------

function SidequestImage({
  sidequest,
  className = "",
}: {
  sidequest: SidequestRow;
  className?: string;
}) {
  const imageUrl = safeImageUrl(
    sidequest.photoUrl
  );

  return (
    <div
      className={`flex shrink-0 items-center justify-center overflow-hidden bg-[#F3E7D7] text-[#AA795F] ${className}`}
    >
      {imageUrl ? (
        <img
          src={imageUrl}
          alt={
            sidequest.photoPlace
              ? `Photo of ${sidequest.photoPlace}`
              : `Photo for ${sidequest.title}`
          }
          title={
            sidequest.photoCredit
              ? `Photo: ${sidequest.photoCredit}`
              : undefined
          }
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
          <Map
            size={19}
            strokeWidth={1.6}
            aria-hidden="true"
          />

          <span className="text-[9px] font-medium">
            No photo
          </span>
        </div>
      )}
    </div>
  );
}

// --------------------------------------------
// VISIBILITY STATUS
// --------------------------------------------

function VisibilityStatus({
  published,
}: {
  published: boolean;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-[11px] font-semibold ${
        published
          ? "bg-[#F0DCC2] text-[#895942]"
          : "bg-[#F1ECE5] text-[#74695F]"
      }`}
    >
      <span
        aria-hidden="true"
        className={`h-1.5 w-1.5 rounded-full ${
          published
            ? "bg-[#C58469]"
            : "bg-[#A69B91]"
        }`}
      />

      {published
        ? "Published"
        : "Unpublished"}
    </span>
  );
}

// --------------------------------------------
// MAIN SIDEQUESTS MANAGEMENT
// --------------------------------------------

export default function SidequestsManagement({
  sidequests,
}: {
  sidequests: SidequestRow[];
}) {
  const [searchField, setSearchField] =
    useState("all");

  const [searchQuery, setSearchQuery] =
    useState("");

  const [sortBy, setSortBy] =
    useState<SortMode>("newest");

  const [view, setView] =
    useState<ViewMode>("table");

  // Keep five rows as the default.
  const [perPage, setPerPage] =
    useState("5");

  const [page, setPage] = useState(1);

  // ------------------------------------------
  // LIVE SEARCH AND SORTING
  // ------------------------------------------

  const filteredSidequests = useMemo(() => {
    const query = searchQuery
      .trim()
      .toLowerCase();

    const result = sidequests.filter(
      (sidequest) => {
        const title =
          sidequest.title.toLowerCase();

        const preview =
          sidequest.preview.toLowerCase();

        const request =
          sidequest.request.toLowerCase();

        const creator =
          sidequest.creator.toLowerCase();

        const id =
          sidequest.id.toLowerCase();

        if (!query) return true;

        switch (searchField) {
          case "id":
            return id.includes(query);

          case "title":
            return (
              title.includes(query) ||
              preview.includes(query)
            );

          case "creator":
            return creator.includes(query);

          case "request":
            return request.includes(query);

          default:
            return (
              title.includes(query) ||
              preview.includes(query) ||
              request.includes(query) ||
              creator.includes(query) ||
              id.includes(query)
            );
        }
      }
    );

    // Sort all filtered records before pagination.
    result.sort((a, b) => {
      switch (sortBy) {
        case "title-asc":
          return a.title.localeCompare(b.title);

        case "title-desc":
          return b.title.localeCompare(a.title);

        case "creator-asc":
          return a.creator.localeCompare(b.creator);

        case "creator-desc":
          return b.creator.localeCompare(a.creator);

        case "oldest":
          return (
            getDateValue(a.createdAt) -
            getDateValue(b.createdAt)
          );

        case "newest":
        default:
          return (
            getDateValue(b.createdAt) -
            getDateValue(a.createdAt)
          );
      }
    });

    return result;
  }, [
    sidequests,
    searchField,
    searchQuery,
    sortBy,
  ]);

  // ------------------------------------------
  // PAGINATION
  // ------------------------------------------

  const pageSize = Number(perPage);

  const totalPages = Math.max(
    1,
    Math.ceil(
      filteredSidequests.length / pageSize
    )
  );

  const currentPage = Math.min(
    page,
    totalPages
  );

  const startIndex =
    (currentPage - 1) * pageSize;

  const visibleSidequests =
    filteredSidequests.slice(
      startIndex,
      startIndex + pageSize
    );

  const firstItem =
    filteredSidequests.length > 0
      ? startIndex + 1
      : 0;

  const lastItem = Math.min(
    startIndex + pageSize,
    filteredSidequests.length
  );

  function changeView(nextView: ViewMode) {
    setView(nextView);
    setPage(1);
  }

  // ------------------------------------------
  // PAGE
  // ------------------------------------------

  return (
    <main className="min-h-full bg-[#FAF5EB] px-4 pb-6 pt-0 text-[#26211E] sm:px-6 lg:px-8">

      {/* MAIN CONTAINER */}
      <section className="mx-auto w-full max-w-6xl rounded-[24px] border border-[#E7D9CA] bg-[#F8F0E5] p-5 sm:p-6 lg:p-7">

        {/* PAGE HEADER */}
        <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-[30px] font-bold tracking-[-0.045em] sm:text-[34px]">
              Sidequest Management
            </h1>

            <p className="mt-1.5 text-[14px] text-[#81766D]">
              Search, filter, and review AI-generated itineraries.
            </p>
          </div>

          <Link
            href="/sidequests/new"
            className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#352B26] px-4 text-[12px] font-semibold text-[#FFFCF7] transition-colors hover:bg-[#57433A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C58469]"
          >
            <Sparkles size={15} />
            Create Sidequest
          </Link>
        </header>

        {/* ====================================
            FIRST ROW:
            ALL FIELDS | SEARCH | SORT
        ==================================== */}

        <div className="flex flex-col gap-3 md:flex-row">

          {/* ALL FIELDS */}
          <FilterSelect
            label="Search field"
            value={searchField}
            onChange={(value) => {
              setSearchField(value);
              setPage(1);
            }}
            className="w-full md:w-[145px] md:shrink-0"
            options={[
              {
                value: "all",
                label: "All Fields",
              },
              {
                value: "title",
                label: "Itinerary",
              },
              {
                value: "request",
                label: "Request",
              },
              {
                value: "creator",
                label: "Creator",
              },
              {
                value: "id",
                label: "ID",
              },
            ]}
          />

          {/* LIVE SEARCH */}
          <div className="relative min-w-0 flex-1">
            <Search
              size={17}
              strokeWidth={1.8}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#9C8A7C]"
            />

            <input
              type="search"
              aria-label="Search Sidequests"
              placeholder="Search sidequests..."
              value={searchQuery}
              onChange={(event) => {
                setSearchQuery(
                  event.target.value
                );
                setPage(1);
              }}
              className="h-10 w-full rounded-xl border border-[#DED2C5] bg-[#FFFCF7] pl-10 pr-4 text-[13px] text-[#26211E] outline-none transition-colors placeholder:text-[#A69A90] hover:border-[#C58469] focus:border-[#C58469]"
            />
          </div>

          {/* SORT DROPDOWN */}
          <DateCreatedDropdown
            value={sortBy}
            onChange={(value) => {
              setSortBy(value);
              setPage(1);
            }}
          />
        </div>

        {/* ====================================
            SECOND ROW:
            TABLE / MOSAIC | ITEMS PER PAGE
        ==================================== */}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">

          {/* VIEW TOGGLE */}
          <div
            role="group"
            aria-label="Sidequest display mode"
            className="flex h-10 items-center rounded-xl border border-[#DED2C5] bg-[#FFFCF7] p-1"
          >

            <button
              type="button"
              aria-pressed={view === "table"}
              onClick={() =>
                changeView("table")
              }
              className={`flex h-full cursor-pointer items-center gap-1.5 rounded-lg px-3 text-[12px] font-medium transition-colors ${
                view === "table"
                  ? "bg-[#352B26] text-[#FFFCF7]"
                  : "text-[#81766D] hover:bg-[#F3E7D7]"
              }`}
            >
              <List size={14} />
              Table
            </button>

            <button
              type="button"
              aria-pressed={view === "mosaic"}
              onClick={() =>
                changeView("mosaic")
              }
              className={`flex h-full cursor-pointer items-center gap-1.5 rounded-lg px-3 text-[12px] font-medium transition-colors ${
                view === "mosaic"
                  ? "bg-[#352B26] text-[#FFFCF7]"
                  : "text-[#81766D] hover:bg-[#F3E7D7]"
              }`}
            >
              <Grid2X2 size={14} />
              Mosaic
            </button>
          </div>

          {/* ITEMS PER PAGE */}
          <FilterSelect
            label="Items per page"
            value={perPage}
            onChange={(value) => {
              setPerPage(value);
              setPage(1);
            }}
            className="w-[135px]"
            options={[
              {
                value: "5",
                label: "5 per page",
              },
              {
                value: "10",
                label: "10 per page",
              },
              {
                value: "20",
                label: "20 per page",
              },
            ]}
          />
        </div>

        {/* ====================================
            TABLE VIEW
        ==================================== */}

        {view === "table" && (
          <div className="mt-5 overflow-hidden rounded-[18px] border border-[#E6D9C9] bg-[#FFFCF7]">

            {/* SCROLLABLE TABLE */}
            <div className="max-h-[440px] overflow-auto">
              <table className="w-full min-w-[870px] border-collapse text-left">

                {/* TABLE HEADER */}
                <thead className="sticky top-0 z-10 bg-[#F3E7D7]">
                  <tr className="border-b border-[#E6D9C9]">

                    <th className="w-[12%] px-4 py-3 text-[12px] font-semibold">
                      ID
                    </th>

                    <th className="w-[9%] px-4 py-3 text-[12px] font-semibold">
                      Image
                    </th>

                    <th className="w-[36%] px-4 py-3 text-[12px] font-semibold">
                      Itinerary
                    </th>

                    <th className="w-[15%] px-4 py-3 text-[12px] font-semibold">
                      Creator
                    </th>

                    <th className="w-[15%] px-4 py-3 text-[12px] font-semibold">
                      Created
                    </th>

                    <th className="w-[13%] px-4 py-3 text-[12px] font-semibold">
                      Visibility
                    </th>

                  </tr>
                </thead>

                {/* TABLE BODY */}
                <tbody>

                  {visibleSidequests.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-5 py-12 text-center text-[13px] text-[#81766D]"
                      >
                        No Sidequests match your search.
                      </td>
                    </tr>
                  ) : (
                    visibleSidequests.map(
                      (sidequest) => (
                        <tr
                          key={sidequest.id}
                          className="border-b border-[#E9E1D6] transition-colors last:border-b-0 hover:bg-[#FAF5EB]"
                        >

                          {/* ID */}
                          <td className="px-4 py-3 align-middle">
                            <Link
                              href={`/sidequests/${sidequest.id}`}
                              title={sidequest.id}
                              className="font-mono text-[10px] text-[#81766D] hover:text-[#9B6853]"
                            >
                              {sidequest.id.slice(
                                0,
                                8
                              )}
                              …
                            </Link>
                          </td>

                          {/* IMAGE */}
                          <td className="px-4 py-3 align-middle">
                            <Link
                              href={`/sidequests/${sidequest.id}`}
                              aria-label={`View ${sidequest.title}`}
                              className="inline-flex rounded-lg focus-visible:outline-2 focus-visible:outline-[#C58469]"
                            >
                              <SidequestImage
                                sidequest={sidequest}
                                className="h-[44px] w-[56px] rounded-lg"
                              />
                            </Link>
                          </td>

                          {/* ITINERARY */}
                          <td className="px-4 py-3 align-middle">
                            <div className="min-w-0">

                              <Link
                                href={`/sidequests/${sidequest.id}`}
                                className="inline-flex max-w-full items-center gap-1.5 text-[12px] font-semibold text-[#26211E] hover:text-[#9B6853]"
                              >
                                <span className="line-clamp-1">
                                  {sidequest.title}
                                </span>

                                <ArrowUpRight
                                  size={13}
                                  className="shrink-0 text-[#AA795F]"
                                />
                              </Link>

                              {sidequest.preview && (
                                <p className="mt-1 line-clamp-2 text-[11px] leading-[16px] text-[#81766D]">
                                  {sidequest.preview}
                                </p>
                              )}

                            </div>
                          </td>

                          {/* CREATOR */}
                          <td className="px-4 py-3 align-middle text-[12px] text-[#70665E]">
                            {sidequest.creator}
                          </td>

                          {/* DATE AND TIME CREATED */}
                          <td className="whitespace-nowrap px-4 py-3 align-middle">
                            <p className="text-[12px] font-medium text-[#70665E]">
                              {formatDate(
                                sidequest.createdAt
                              )}
                            </p>

                            <p className="mt-1 text-[10px] text-[#96887C]">
                              {formatTime(
                                sidequest.createdAt
                              )}
                            </p>
                          </td>

                          {/* VISIBILITY */}
                          <td className="px-4 py-3 align-middle">
                            <VisibilityStatus
                              published={
                                sidequest.isPublished
                              }
                            />
                          </td>

                        </tr>
                      )
                    )
                  )}

                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ====================================
            MOSAIC VIEW
        ==================================== */}

        {view === "mosaic" && (
          <div className="mt-5 max-h-[440px] overflow-y-auto">

            {visibleSidequests.length === 0 ? (
              <div className="rounded-[18px] border border-[#E6D9C9] bg-[#FFFCF7] px-5 py-12 text-center text-[13px] text-[#81766D]">
                No Sidequests match your search.
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">

                {visibleSidequests.map(
                  (sidequest) => (
                    <article
                      key={sidequest.id}
                      className="overflow-hidden rounded-[18px] border border-[#E6D9C9] bg-[#FFFCF7] transition-colors hover:border-[#C58469]"
                    >

                      {/* MOSAIC IMAGE */}
                      <Link
                        href={`/sidequests/${sidequest.id}`}
                        aria-label={`View ${sidequest.title}`}
                      >
                        <SidequestImage
                          sidequest={sidequest}
                          className="h-28 w-full"
                        />
                      </Link>

                      {/* MOSAIC CONTENT */}
                      <div className="p-3.5">

                        <Link
                          href={`/sidequests/${sidequest.id}`}
                          className="group flex items-start justify-between gap-2"
                        >
                          <h2 className="line-clamp-2 text-[12px] font-semibold leading-[18px] group-hover:text-[#9B6853]">
                            {sidequest.title}
                          </h2>

                          <ArrowUpRight
                            size={15}
                            className="shrink-0 text-[#AA795F]"
                          />
                        </Link>

                        {/* ITINERARY PREVIEW */}
                        {sidequest.preview && (
                          <p className="mt-1.5 line-clamp-2 text-[11px] leading-4 text-[#81766D]">
                            {sidequest.preview}
                          </p>
                        )}

                        {/* CREATOR AND VISIBILITY */}
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] text-[#81766D]">
                            {sidequest.creator}
                          </span>

                          <VisibilityStatus
                            published={
                              sidequest.isPublished
                            }
                          />
                        </div>

                        {/* DATE AND TIME */}
                        <div className="mt-2 flex flex-wrap items-center gap-1 text-[10px] text-[#9C8E83]">
                          <span>
                            {formatDate(
                              sidequest.createdAt
                            )}
                          </span>

                          <span>·</span>

                          <span>
                            {formatTime(
                              sidequest.createdAt
                            )}
                          </span>
                        </div>

                        {/* PHOTO ATTRIBUTION */}
                        {sidequest.photoCredit && (
                          <p className="mt-2 line-clamp-2 text-[10px] text-[#9C8E83]">
                            Photo:{" "}
                            {sidequest.photoCredit}

                            {sidequest.photoLicense &&
                              ` · ${sidequest.photoLicense}`}

                            {safeImageUrl(
                              sidequest.photoSourceUrl
                            ) && (
                              <>
                                {" · "}

                                <a
                                  href={
                                    safeImageUrl(
                                      sidequest.photoSourceUrl
                                    )!
                                  }
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="underline hover:text-[#9B6853]"
                                >
                                  Source
                                </a>
                              </>
                            )}
                          </p>
                        )}

                      </div>
                    </article>
                  )
                )}

              </div>
            )}
          </div>
        )}

        {/* ====================================
            PAGINATION FOOTER
        ==================================== */}

        <footer className="mt-4 flex flex-wrap items-center justify-between gap-3">

          {/* ITEMS SHOWN */}
          <p className="text-[11px] text-[#81766D]">
            Showing {firstItem}–{lastItem} of{" "}
            {filteredSidequests.length} Sidequests
          </p>

          {/* PAGE CONTROLS */}
          {totalPages > 1 && (
            <div className="flex items-center gap-2">

              <button
                type="button"
                disabled={currentPage === 1}
                aria-label="Previous page"
                onClick={() =>
                  setPage((current) =>
                    Math.max(
                      1,
                      current - 1
                    )
                  )
                }
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#DED2C5] bg-[#FFFCF7] transition-colors hover:border-[#C58469] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ArrowLeft size={15} />
              </button>

              <span className="min-w-[82px] text-center text-[11px] font-medium tabular-nums text-[#70665E]">
                Page {currentPage} of{" "}
                {totalPages}
              </span>

              <button
                type="button"
                disabled={
                  currentPage === totalPages
                }
                aria-label="Next page"
                onClick={() =>
                  setPage((current) =>
                    Math.min(
                      totalPages,
                      current + 1
                    )
                  )
                }
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#DED2C5] bg-[#FFFCF7] transition-colors hover:border-[#C58469] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ArrowRight size={15} />
              </button>

            </div>
          )}
        </footer>

      </section>
    </main>
  );
}
