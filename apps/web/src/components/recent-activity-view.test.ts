import { CATEGORIES, type Category } from "@fg/shared";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ChildRecent } from "../lib/recent-activity";
import { RecentActivityView } from "./recent-activity-view";

const NOW = new Date("2026-11-29T02:00:00Z");
const zero = () => Object.fromEntries(CATEGORIES.map((c) => [c, 0])) as Record<Category, number>;

const MAX: ChildRecent = {
  childId: "child-1",
  name: "Max",
  lastConnection: { at: "2026-11-29T01:58:00Z", browser: "firefox" },
  activeNow: true,
  lastBrowsing: "2026-11-29T01:57:00Z",
  activeSeconds: 270,
  topSites: [{ domain: "vnexpress.net", seconds: 180, category: "news" }],
  byCategory: { ...zero(), news: 180, social: 90 },
  blocked: [{ domain: "tiktok.com", count: 2 }],
};

const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const render = (props: Parameters<typeof RecentActivityView>[0]) => renderToStaticMarkup(createElement(RecentActivityView, props));

describe("RecentActivityView", () => {
  it("Card content", () => {
    const html = render({ result: { status: "ok", children: [MAX] }, now: NOW });
    const t = text(html);
    for (const s of ["Max", "Last 12 hours", "Firefox", "2 min ago", "Active now", "vnexpress.net", "News", "tiktok.com"]) expect(t).toContain(s);
    expect(t).toMatch(/tiktok\.com[^0-9]*2/);
    expect(html).toContain('href="/dashboard/usage/child-1"');
    expect(html).toContain('href="/dashboard/children/child-1/rules"');
  });

  it("Empty and never connected", () => {
    const empty: ChildRecent = { ...MAX, lastConnection: null, activeNow: false, lastBrowsing: null, activeSeconds: 0, topSites: [], byCategory: zero(), blocked: [] };
    const t = text(render({ result: { status: "ok", children: [empty] }, now: NOW }));
    expect(t).toContain("No browsing in the last 12 hours");
    expect(t).toContain("Never connected");
    expect(t).not.toContain("Active now");
  });

  it("Load failure", () => {
    expect(render({ result: { status: "error" }, now: NOW })).toContain("Recent activity could not be loaded");
  });
});

describe("RecentActivityView with custom categories", () => {
  const READING = "0b6e3c4e-1f0a-4c55-9d1a-2f3b4c5d6e7f";
  it("Top-site pill and By category show the custom name", () => {
    const child: ChildRecent = {
      ...MAX,
      topSites: [{ domain: "vnexpress.net", seconds: 180, category: READING }],
      byCategory: { ...zero(), social: 90, [READING]: 180 },
    };
    const t = text(render({ result: { status: "ok", children: [child], custom: [{ id: READING, name: "Reading" }] }, now: NOW }));
    const byCategory = t.slice(t.indexOf("By category"));
    expect(t).toContain("Reading");
    expect(byCategory.indexOf("Reading")).toBeLessThan(byCategory.indexOf("Social"));
    expect(t).not.toContain(READING);
  });
});
