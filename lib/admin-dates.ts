const timeZone = "America/New_York";
const dateFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone, month: "short", day: "numeric", year: "numeric",
});
const timeFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone, hour: "numeric", minute: "2-digit", hour12: true, timeZoneName: "short",
});

type DateValue = string | null | undefined;

function parseTimestamp(value: DateValue) {
  // Supabase supplies an explicit offset. Reject ambiguous wall-clock values
  // so the user's browser timezone cannot influence the result.
  if (!value || !/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})$/i.test(value)) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}

export function formatDate(value: DateValue, fallback = "Not recorded") {
  // A calendar date with no time already represents a day, not an instant.
  if (value && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const date = parseTimestamp(`${value}T12:00:00Z`);
    return date?.toISOString().startsWith(value) ? dateFormatter.format(date) : fallback;
  }
  const date = parseTimestamp(value);
  return date ? dateFormatter.format(date) : fallback;
}

export function formatTime(value: DateValue, fallback = "Not recorded") {
  const date = parseTimestamp(value);
  return date ? timeFormatter.format(date) : fallback;
}

export function formatDateTimeParts(value: DateValue) {
  const date = parseTimestamp(value);
  return date ? { date: dateFormatter.format(date), time: timeFormatter.format(date) } : null;
}

export function formatDateTime(value: DateValue, fallback = "Not recorded") {
  const parts = formatDateTimeParts(value);
  return parts ? `${parts.date}, ${parts.time}` : fallback;
}
