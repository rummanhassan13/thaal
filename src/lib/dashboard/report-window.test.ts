import { expect, it } from "vitest";
import { reportWindow } from "./report-window";

it.each([
  ["Asia/Karachi", 1, "2026-12-21T19:01Z", "2026-12-21T19:00:00.000Z"],
  ["America/New_York", 7, "2026-03-10T15:00Z", "2026-03-04T05:00:00.000Z"],
  ["Europe/London", 30, "2026-11-02T10:00Z", "2026-10-03T23:00:00.000Z"],
  ["Asia/Kathmandu", 1, "2027-01-01T00:00Z", "2026-12-31T18:15:00.000Z"],
] as const)("uses branch midnight in %s for %i days", (zone, days, time, from) => {
  const now = new Date(time);
  expect(reportWindow(zone, days, now)).toEqual({ from, to: now.toISOString() });
});
