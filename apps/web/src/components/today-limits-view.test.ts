import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ChildLimits, TodayLimitsResult } from "../lib/today-limits";
import { TodayLimitsView } from "./today-limits-view";

const render = (result: TodayLimitsResult) => renderToStaticMarkup(createElement(TodayLimitsView, { result }));
const text = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");

const games = { category: "games", minutesPerDay: 60, usedSeconds: 1350, reached: false } as const;
const leo: ChildLimits = {
  childId: "c 1",
  name: "Leo",
  allowedHours: { start: "07:00", end: "21:30" },
  rows: [{ category: "social", minutesPerDay: 30, usedSeconds: 1830, reached: true }, games],
};

describe("TodayLimitsView", () => {
  it("Rows and headline", () => {
    const html = render({ status: "ok", children: [leo] });
    const t = text(html);
    expect(t).toContain("Today's limits");
    expect(t).toContain("Leo");
    expect(t).toContain("Social limit reached");
    expect(t).toContain("22 of 60 min");
    expect(t).toContain("30 of 30 min");
    expect(t).toContain("07:00 to 21:30");
    expect(html).toContain('href="/dashboard/children/c%201/rules"');
    // Bars: 37.5 % for games, capped at 100 % for social.
    expect(html).toContain("width:37.5%");
    expect(html).toContain("width:100%");
  });

  it("No limits and within limits", () => {
    const mia: ChildLimits = { childId: "c2", name: "Mia", allowedHours: null, rows: [] };
    const max: ChildLimits = { childId: "c3", name: "Max", allowedHours: null, rows: [games] };
    const t = text(render({ status: "ok", children: [mia, max] }));
    expect(t).toContain("No daily limits");
    expect(t).toContain("Set limits for Mia");
    expect(t).toContain("Within limits");
    expect(t).not.toContain("to 21:30");
  });

  it("counts several reached limits", () => {
    const both: ChildLimits = { ...leo, rows: leo.rows.map((r) => ({ ...r, reached: true })) };
    expect(text(render({ status: "ok", children: [both] }))).toContain("2 limits reached");
  });

  it("shows an alert when the read failed", () => {
    const html = render({ status: "error" });
    expect(html).toContain('role="alert"');
    expect(text(html)).toContain("Could not load today's limits.");
  });

  it("renders nothing without children", () => {
    expect(render({ status: "ok", children: [] })).toBe("");
  });
});

describe("TodayLimitsView with custom categories", () => {
  const VIDEOS = "0b6e3c4e-1f0a-4c55-9d1a-2f3b4c5d6e7f";
  it("A reached custom limit is named", () => {
    const child: ChildLimits = { ...leo, rows: [games, { category: VIDEOS, minutesPerDay: 30, usedSeconds: 1800, reached: true }] };
    const t = text(render({ status: "ok", children: [child], custom: [{ id: VIDEOS, name: "School videos" }] }));
    expect(t).toContain("School videos limit reached");
    expect(t).toContain("30 of 30 min");
    expect(t).not.toContain(VIDEOS);
  });
});
