import assert from "node:assert/strict";
import test from "node:test";
import { formatDate, formatDateTime, formatDateTimeParts, formatTime } from "../lib/admin-dates.ts";

test("formats New York dates and timestamps across a UTC day boundary", () => {
  const value = "2026-11-30T02:03:00.123456+00:00";
  assert.equal(formatDate(value), "Nov 29, 2026");
  assert.equal(formatDateTime(value), "Nov 29, 2026, 9:03 PM EST");
  assert.deepEqual(formatDateTimeParts(value), { date: "Nov 29, 2026", time: "9:03 PM EST" });
  assert.equal(formatDate("2026-11-29"), "Nov 29, 2026");
});

test("uses EDT and distinguishes both occurrences of the fall-back hour", () => {
  assert.equal(formatTime("2026-07-01T16:05:00Z"), "12:05 PM EDT");
  assert.equal(formatTime("2026-11-01T05:30:00Z"), "1:30 AM EDT");
  assert.equal(formatTime("2026-11-01T06:30:00Z"), "1:30 AM EST");
  assert.equal(formatDateTime("2026-11-28T23:42:03-06:00"), "Nov 29, 2026, 12:42 AM EST");
});

test("handles missing, malformed, and timezone-ambiguous values gracefully", () => {
  for (const value of [null, undefined, "", "invalid", "2026-11-29T21:03:00", "2026-13-01T09:00:00Z"]) {
    assert.equal(formatDate(value, "—"), "—");
    assert.equal(formatDateTime(value), "Not recorded");
    assert.equal(formatDateTimeParts(value), null);
  }
  assert.equal(formatDate("2026-02-30", "—"), "—");
});
