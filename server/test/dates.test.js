import { test } from "node:test";
import assert from "node:assert/strict";
import "./helpers.js";
import { reportRange, isValidDateString, isFuture, todayString } from "../src/dates.js";

test("report ranges match the assignment examples", () => {
  assert.deepEqual(reportRange("daily", "2026-10-15"), { from: "2026-10-15", to: "2026-10-15" });
  assert.deepEqual(reportRange("mtd", "2026-10-15"), { from: "2026-10-01", to: "2026-10-15" });
  assert.deepEqual(reportRange("monthly", "2026-10-15"), { from: "2026-09-01", to: "2026-09-30" });
});

test("monthly report crosses the year boundary and handles leap years", () => {
  assert.deepEqual(reportRange("monthly", "2026-01-10"), { from: "2025-12-01", to: "2025-12-31" });
  assert.deepEqual(reportRange("monthly", "2024-03-05"), { from: "2024-02-01", to: "2024-02-29" });
});

test("date validation rejects impossible dates", () => {
  assert.equal(isValidDateString("2026-02-30"), false);
  assert.equal(isValidDateString("15/10/2026"), false);
  assert.equal(isValidDateString("2026-10-15"), true);
});

test("isFuture compares against today in the app timezone", () => {
  const now = new Date("2026-10-15T12:00:00Z");
  assert.equal(todayString(now), "2026-10-15");
  assert.equal(isFuture("2026-10-16", now), true);
  assert.equal(isFuture("2026-10-15", now), false);
});
