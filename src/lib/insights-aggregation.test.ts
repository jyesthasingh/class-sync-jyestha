import { describe, expect, it } from "bun:test";
import { getRecentWeekStarts } from "./insights-aggregation";

describe("getRecentWeekStarts", () => {
  it("returns exactly eight Monday-starting weeks, including the current week", () => {
    expect(getRecentWeekStarts(new Date("2026-11-17T12:00:00.000Z"))).toEqual([
      "2026-09-28",
      "2026-10-05",
      "2026-10-12",
      "2026-10-19",
      "2026-10-26",
      "2026-11-02",
      "2026-11-09",
      "2026-11-16",
    ]);
  });
});