import { CATEGORIES, type CategoryTotals } from "@fg/shared";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { UsageView } from "../app/dashboard/usage/[childId]/usage-view";
import { ACTIVE_TIME_NOTE } from "../lib/active-time";
import type { ChildRecent } from "../lib/recent-activity";
import { RecentActivityView } from "./recent-activity-view";

const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");

describe("Active time explanation", () => {
  it("states what counts and what does not", () => {
    for (const part of ["keyboard or mouse", "60 seconds", "browser window in front", "other apps", "PDF", "saved on the computer"]) {
      expect(ACTIVE_TIME_NOTE, part).toContain(part);
    }
  });

  it("is shown under the overview's activity cards", () => {
    const max: ChildRecent = {
      childId: "c1",
      name: "Max",
      lastConnection: null,
      activeNow: false,
      lastBrowsing: null,
      activeSeconds: 0,
      topSites: [],
      byCategory: Object.fromEntries(CATEGORIES.map((c) => [c, 0])) as CategoryTotals,
      blocked: [],
    };
    const now = new Date("2026-12-02T01:00:00Z");
    expect(text(renderToStaticMarkup(createElement(RecentActivityView, { result: { status: "ok", children: [max] }, now })))).toContain(ACTIVE_TIME_NOTE);
    expect(text(renderToStaticMarkup(createElement(RecentActivityView, { result: { status: "ok", children: [] }, now })))).not.toContain(ACTIVE_TIME_NOTE);
    expect(text(renderToStaticMarkup(createElement(RecentActivityView, { result: { status: "error" }, now })))).not.toContain(ACTIVE_TIME_NOTE);
  });

  it("is shown on the usage page for today and the week", () => {
    const result = { status: "ok" as const, days: [{ day: "2026-12-01", domain: "khanacademy.org", seconds: 600 }], timeline: [], overrides: {} };
    for (const view of ["today", "week"] as const) {
      const html = renderToStaticMarkup(createElement(UsageView, { result, view, tz: "UTC", today: "2026-12-01" }));
      expect(text(html), view).toContain(ACTIVE_TIME_NOTE);
    }
  });
});
