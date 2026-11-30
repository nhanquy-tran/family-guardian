import { describe, expect, it } from "vitest";
import { formatDayHeading, formatLocalTime } from "./local-time";

describe("formatLocalTime", () => {
  it("formats in the given timezone, reading a missing or invalid one as UTC", () => {
    const iso = "2026-11-21T10:40:00.000Z";
    expect(formatLocalTime(iso, "Asia/Ho_Chi_Minh")).toBe("21 Nov, 17:40 GMT+7");
    expect(formatLocalTime(iso, "UTC")).toBe("21 Nov, 10:40 UTC");
    expect(formatLocalTime(iso, "Not/AZone")).toBe("21 Nov, 10:40 UTC");
    expect(formatLocalTime(iso, "")).toBe("21 Nov, 10:40 UTC");
  });

  it("moves the date across midnight", () => {
    expect(formatLocalTime("2026-11-21T20:30:00.000Z", "Asia/Ho_Chi_Minh")).toBe("22 Nov, 03:30 GMT+7");
  });
});

describe("formatDayHeading", () => {
  it("Overview date in the family timezone", () => {
    expect(formatDayHeading(new Date("2026-11-29T20:30:00Z"), "Asia/Ho_Chi_Minh")).toBe("Monday 30 November");
    expect(formatDayHeading(new Date("2026-11-29T20:30:00Z"), "Not/AZone")).toBe("Sunday 29 November");
  });
});
