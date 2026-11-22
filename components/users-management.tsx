"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  Check,
  ChevronDown,
  Clock3,
  Copy,
  Mail,
  Map,
  MoreHorizontal,
  Search,
  ThumbsUp,
} from "lucide-react";

export type UserRow = {
  id: string;
  name: string;
  email: string;
  createdAt: string | null;
  isSuperAdmin: boolean;
  sidequestsCreated: number;
  votesCast: number;
  lastSignInAt: string | null;
};

type SelectOption = {
  value: string;
  label: string;
};

// --------------------------------------------
// STANDARD FILTER DROPDOWN
// --------------------------------------------

function FilterSelect({
  value,
  onChange,
  options,
  label,
  className = "",
}: {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  label: string;
  className?: string;
}) {
  return (
    <div className={`relative ${className}`}>
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 w-full cursor-pointer appearance-none rounded-xl border border-[#DED2C5] bg-[#FFFCF7] px-3.5 pr-9 text-[13px] font-medium text-[#352D28] outline-none transition-colors hover:border-[#C58469] focus:border-[#C58469]"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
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
// DATE UTILITIES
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

  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "America/New_York",
  });
}

function formatSignIn(value: string | null) {
  if (!value) return null;

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return {
    date: date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "America/New_York",
    }),

    time: date.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      timeZone: "America/New_York",
      timeZoneName: "short",
    }),
  };
}

// --------------------------------------------
// USER INITIALS
// --------------------------------------------

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/);

  if (parts.length > 1) {
    return (
      parts[0].charAt(0) +
      parts[parts.length - 1].charAt(0)
    ).toUpperCase();
  }

  return name.slice(0, 2).toUpperCase() || "U";
}

// --------------------------------------------
// DATE CREATED DROPDOWN
// --------------------------------------------

function DateSortDropdown({
  value,
  onChange,
}: {
  value: "newest" | "oldest";
  onChange: (value: "newest" | "oldest") => void;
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
    value: "newest" | "oldest";
    label: string;
  }[] = [
    { value: "newest", label: "Newest first" },
    { value: "oldest", label: "Oldest first" },
  ];

  return (
    <div
      ref={dropdownRef}
      className="relative w-[155px]"
    >
      <button
        type="button"
        aria-label="Date Created sorting"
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
          aria-label="Date Created options"
          className="absolute left-0 top-full z-30 mt-2 w-[180px] rounded-xl border border-[#E6D9C9] bg-[#FFFCF7] p-1 shadow-[0_12px_28px_rgba(38,33,30,0.12)]"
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
              className={`flex w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2.5 text-left text-[13px] transition-colors hover:bg-[#F3E7D7] ${
                value === option.value
                  ? "font-semibold text-[#9B6853]"
                  : "text-[#352D28]"
              }`}
            >
              {option.label}

              {value === option.value && (
                <Check size={15} />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// --------------------------------------------
// READ-ONLY SUPER ADMIN STATUS
// --------------------------------------------

function RoleControl({
  user,
}: {
  user: UserRow;
}) {
  const [showDetails, setShowDetails] = useState(false);
  const enabled = user.isSuperAdmin;

  return (
    <div>
      <button
        type="button"
        aria-label={`View Super Admin status for ${user.name}`}
        aria-expanded={showDetails}
        title="View role status"
        onClick={() =>
          setShowDetails((current) => !current)
        }
        className="inline-flex cursor-pointer items-center gap-2.5 rounded-lg px-1 py-1 transition-colors hover:bg-[#F3E7D7] focus-visible:outline-2 focus-visible:outline-[#C58469]"
      >
        <span
          aria-hidden="true"
          className={`relative inline-flex h-[20px] w-[36px] shrink-0 rounded-full ${
            enabled
              ? "bg-[#C58469]"
              : "bg-[#D8D0C8]"
          }`}
        >
          <span
            className={`absolute top-[3px] h-[14px] w-[14px] rounded-full bg-[#FFFCF7] shadow-sm ${
              enabled
                ? "left-[19px]"
                : "left-[3px]"
            }`}
          />
        </span>

        <span
          className={`whitespace-nowrap text-[12px] font-medium ${
            enabled
              ? "text-[#895942]"
              : "text-[#70665E]"
          }`}
        >
          Super Admin
        </span>
      </button>

      {showDetails && (
        <div
          role="status"
          className="mt-2 max-w-[180px] rounded-lg bg-[#F5EEE5] px-3 py-2 text-[11px] leading-4 text-[#70665E]"
        >
          {enabled
            ? "Administrator access is enabled."
            : "Administrator access is not granted."}

          <p className="mt-1 text-[#9B6853]">
            Read-only
          </p>
        </div>
      )}
    </div>
  );
}

// --------------------------------------------
// USERS MANAGEMENT
// --------------------------------------------

export default function UsersManagement({
  users,
}: {
  users: UserRow[];
}) {
  const [searchField, setSearchField] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");

  const [sortBy, setSortBy] = useState<
    "newest" | "oldest"
  >("newest");

  const [openActionId, setOpenActionId] =
    useState<string | null>(null);

  const [actionFeedback, setActionFeedback] =
    useState<{
      id: string;
      message: string;
    } | null>(null);

  const actionMenuRef = useRef<HTMLDivElement>(null);

  // ------------------------------------------
  // CLOSE ACTION MENU
  // ------------------------------------------

  useEffect(() => {
    if (!openActionId) return;

    function handleOutsideClick(event: PointerEvent) {
      if (
        actionMenuRef.current &&
        !actionMenuRef.current.contains(
          event.target as Node
        )
      ) {
        setOpenActionId(null);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpenActionId(null);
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
  }, [openActionId]);

  // ------------------------------------------
  // LIVE SEARCH, FILTERING, SORTING
  // ------------------------------------------

  const filteredUsers = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    const result = users.filter((user) => {
      const name = user.name.toLowerCase();
      const email = user.email.toLowerCase();
      const id = user.id.toLowerCase();

      const matchesSearch =
        !query ||
        (searchField === "name"
          ? name.includes(query)
          : searchField === "email"
            ? email.includes(query)
            : searchField === "id"
              ? id.includes(query)
              : name.includes(query) ||
                email.includes(query) ||
                id.includes(query));

      const matchesRole =
        roleFilter === "all" ||
        (roleFilter === "admin" &&
          user.isSuperAdmin) ||
        (roleFilter === "regular" &&
          !user.isSuperAdmin);

      return matchesSearch && matchesRole;
    });

    result.sort((a, b) => {
      const dateA = getDateValue(a.createdAt);
      const dateB = getDateValue(b.createdAt);

      return sortBy === "oldest"
        ? dateA - dateB
        : dateB - dateA;
    });

    return result;
  }, [
    users,
    searchField,
    searchQuery,
    roleFilter,
    sortBy,
  ]);

  // ------------------------------------------
  // COPY ACTIONS
  // ------------------------------------------

  async function copyValue(
    id: string,
    value: string,
    label: string
  ) {
    try {
      await navigator.clipboard.writeText(value);

      setActionFeedback({
        id,
        message: `${label} copied`,
      });
    } catch {
      setActionFeedback({
        id,
        message: "Copy failed",
      });
    }

    setOpenActionId(null);
  }

  return (
    <main className="min-h-full bg-[#FAF5EB] px-4 pb-8 pt-0 text-[#26211E] sm:px-6 lg:px-8">

      {/* MATCHES OVERVIEW CONTAINER COLOR */}
      <section className="mx-auto w-full max-w-6xl rounded-[24px] border border-[#E7D9CA] bg-[#F8F0E5] p-5 sm:p-6 lg:p-7">

        {/* PAGE HEADER */}
        <header className="mb-6">
          <h1 className="text-[30px] font-bold tracking-[-0.045em] sm:text-[34px]">
            User Management
          </h1>

          <p className="mt-1.5 text-[14px] text-[#81766D]">
            Search, filter, and manage account activity.
          </p>
        </header>

        {/* SEARCH AND FILTERS */}
        <div className="space-y-3">

          {/* SEARCH ROW */}
          <div className="flex flex-col gap-3 sm:flex-row">

            <FilterSelect
              label="Search field"
              value={searchField}
              onChange={setSearchField}
              className="w-full sm:w-[145px] sm:shrink-0"
              options={[
                { value: "all", label: "All Fields" },
                { value: "name", label: "Name" },
                { value: "email", label: "Email" },
                { value: "id", label: "User ID" },
              ]}
            />

            <div className="relative min-w-0 flex-1">
              <Search
                size={17}
                strokeWidth={1.8}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#9C8A7C]"
              />

              <input
                type="search"
                aria-label="Search users"
                placeholder="Search users..."
                value={searchQuery}
                onChange={(event) =>
                  setSearchQuery(event.target.value)
                }
                className="h-10 w-full rounded-xl border border-[#DED2C5] bg-[#FFFCF7] pl-10 pr-4 text-[13px] text-[#26211E] outline-none transition-colors placeholder:text-[#A69A90] hover:border-[#C58469] focus:border-[#C58469]"
              />
            </div>
          </div>

          {/* FILTER ROW */}
          <div className="flex flex-wrap items-center gap-3">

            <FilterSelect
              label="Filter by role"
              value={roleFilter}
              onChange={setRoleFilter}
              className="w-[150px]"
              options={[
                { value: "all", label: "All Users" },
                { value: "regular", label: "Regular Users" },
                { value: "admin", label: "Super Admins" },
              ]}
            />

            <DateSortDropdown
              value={sortBy}
              onChange={setSortBy}
            />
          </div>
        </div>

        {/* USERS TABLE */}
        <div className="mt-6 overflow-x-auto rounded-[18px] border border-[#E6D9C9] bg-[#FFFCF7]">
          <table className="w-full min-w-[900px] border-collapse text-left">

            {/* COLUMN HEADINGS */}
            <thead className="bg-[#F3E7D7]">
              <tr className="border-b border-[#E6D9C9]">

                <th className="w-[30%] px-4 py-3.5 text-[12px] font-semibold">
                  User Info
                </th>

                <th className="w-[22%] px-4 py-3.5 text-[12px] font-semibold">
                  Activity
                </th>

                <th className="w-[16%] px-4 py-3.5 text-[12px] font-semibold">
                  Signup Date
                </th>

                <th className="w-[16%] px-4 py-3.5 text-[12px] font-semibold">
                  Roles
                </th>

                <th className="w-[16%] px-4 py-3.5 text-[12px] font-semibold">
                  Actions
                </th>
              </tr>
            </thead>

            {/* USER ROWS */}
            <tbody>
              {filteredUsers.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-5 py-12 text-center text-[13px] text-[#81766D]"
                  >
                    No users match your search.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((user) => {
                  const signIn = formatSignIn(
                    user.lastSignInAt
                  );

                  const menuIsOpen =
                    openActionId === user.id;

                  const feedback =
                    actionFeedback?.id === user.id
                      ? actionFeedback.message
                      : null;

                  return (
                    <tr
                      key={user.id}
                      className="border-b border-[#E9E1D6] transition-colors last:border-b-0 hover:bg-[#FAF5EB]"
                    >

                      {/* USER INFO */}
                      <td className="px-4 py-4 align-middle">
                        <div className="flex items-center gap-3">

                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F0DCC2] text-[12px] font-bold text-[#352B26]">
                            {getInitials(user.name)}
                          </div>

                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-semibold">
                              {user.name}
                            </p>

                            <p className="mt-0.5 truncate text-[12px] text-[#81766D]">
                              {user.email}
                            </p>

                            <p
                              className="mt-1 truncate font-mono text-[10px] text-[#A09388]"
                              title={user.id}
                            >
                              ID: {user.id.slice(0, 8)}…
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* ACTIVITY — ICONS AND NUMBERS ONLY */}
                      <td className="px-4 py-4 align-middle">
                        <div className="ml-2 space-y-2.5">

                          {/* SIDEQUEST COUNT */}
                          <div
                            className="flex items-center gap-1.5"
                            title={`${user.sidequestsCreated} Sidequests created`}
                          >
                            <Map
                              size={15}
                              strokeWidth={1.8}
                              aria-hidden="true"
                              className="shrink-0 text-[#B17D66]"
                            />

                            <span className="text-[12px] font-semibold tabular-nums text-[#26211E]">
                              <span className="sr-only">
                                Sidequests created:
                              </span>
                              {user.sidequestsCreated}
                            </span>
                          </div>

                          {/* VOTE COUNT */}
                          <div
                            className="flex items-center gap-1.5"
                            title={`${user.votesCast} Votes`}
                          >
                            <ThumbsUp
                              size={15}
                              strokeWidth={1.8}
                              aria-hidden="true"
                              className="shrink-0 text-[#B17D66]"
                            />

                            <span className="text-[12px] font-semibold tabular-nums text-[#26211E]">
                              <span className="sr-only">
                                Votes:
                              </span>
                              {user.votesCast}
                            </span>
                          </div>

                        </div>
                      </td>

                      {/* SIGNUP DATE */}
                      <td className="px-4 py-4 align-middle text-[12px] text-[#70665E]">
                        {formatDate(user.createdAt)}
                      </td>

                      {/* ROLES */}
                      <td className="px-4 py-4 align-middle">
                        <RoleControl user={user} />
                      </td>

                      {/* ACTIONS */}
                      <td className="px-4 py-4 align-middle">
                        <div
                          ref={
                            menuIsOpen
                              ? actionMenuRef
                              : undefined
                          }
                          className="relative"
                        >
                          <div className="flex items-center justify-between gap-2">

                            {/* ACTUAL LAST SIGN-IN */}
                            <div className="flex min-w-0 items-start gap-1.5">
                              <Clock3
                                size={14}
                                strokeWidth={1.8}
                                aria-hidden="true"
                                className="mt-0.5 shrink-0 text-[#B17D66]"
                              />

                              {signIn ? (
                                <time
                                  dateTime={
                                    user.lastSignInAt ??
                                    undefined
                                  }
                                  className="min-w-0"
                                >
                                  <span className="block whitespace-nowrap text-[12px] font-medium">
                                    {signIn.date}
                                  </span>

                                  <span className="mt-1 block whitespace-nowrap text-[11px] text-[#81766D]">
                                    {signIn.time}
                                  </span>
                                </time>
                              ) : (
                                <span className="text-[11px] text-[#81766D]">
                                  No sign-in recorded
                                </span>
                              )}
                            </div>

                            {/* MORE ACTIONS */}
                            <button
                              type="button"
                              title="More actions"
                              aria-label={`More actions for ${user.name}`}
                              aria-expanded={menuIsOpen}
                              onClick={() => {
                                setOpenActionId(
                                  menuIsOpen
                                    ? null
                                    : user.id
                                );

                                setActionFeedback(null);
                              }}
                              className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#81766D] transition-colors hover:bg-[#F3E7D7] hover:text-[#9B6853] focus-visible:outline-2 focus-visible:outline-[#C58469]"
                            >
                              <MoreHorizontal size={19} />
                            </button>
                          </div>

                          {/* ACTIONS MENU */}
                          {menuIsOpen && (
                            <div className="mt-2 space-y-1 rounded-xl border border-[#E6D9C9] bg-[#FFFCF7] p-1.5 shadow-sm">

                              <button
                                type="button"
                                onClick={() =>
                                  copyValue(
                                    user.id,
                                    user.id,
                                    "User ID"
                                  )
                                }
                                className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-left text-[11px] text-[#352D28] hover:bg-[#F3E7D7]"
                              >
                                <Copy
                                  size={14}
                                  className="text-[#B17D66]"
                                />
                                Copy User ID
                              </button>

                              {user.email !== "Not available" && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    copyValue(
                                      user.id,
                                      user.email,
                                      "Email"
                                    )
                                  }
                                  className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-left text-[11px] text-[#352D28] hover:bg-[#F3E7D7]"
                                >
                                  <Mail
                                    size={14}
                                    className="text-[#B17D66]"
                                  />
                                  Copy Email
                                </button>
                              )}
                            </div>
                          )}

                          {feedback && (
                            <p
                              role="status"
                              className="mt-1 text-[10px] text-[#9B6853]"
                            >
                              {feedback}
                            </p>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
