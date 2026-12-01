import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { loadRecentActivity, onlineSummary, summarizeRecent, type RecentInput } from "./recent-activity";

const TZ = "Asia/Ho_Chi_Minh";
const NOW = new Date("2026-11-29T02:00:00Z");

const base: RecentInput = {
  tz: TZ,
  now: NOW,
  overrides: {},
  devices: [],
  timeline: [
    { day: "2026-11-28", minuteOfDay: 1260, domains: ["roblox.com"], seconds: [60] },
    { day: "2026-11-28", minuteOfDay: 1320, domains: ["vnexpress.net"], seconds: [120] },
    { day: "2026-11-29", minuteOfDay: 480, domains: ["tiktok.com", "vnexpress.net"], seconds: [30, 60] },
    { day: "2026-11-28", minuteOfDay: 1259, domains: ["roblox.com"], seconds: [60] },
  ],
  blocks: [],
};

describe("summarizeRecent", () => {
  it("Window across midnight", () => {
    const s = summarizeRecent(base);
    expect(s.activeSeconds).toBe(270);
    expect(s.topSites).toEqual([
      { domain: "vnexpress.net", seconds: 180, category: "news" },
      { domain: "roblox.com", seconds: 60, category: "games" },
      { domain: "tiktok.com", seconds: 30, category: "social" },
    ]);
    expect(s.lastBrowsing).toBe("2026-11-29T01:00:00.000Z");
  });

  it("Last connection and active now", () => {
    const devices = [
      { browser: "chrome", lastSeenAt: "2026-11-29T01:50:00Z" },
      { browser: "firefox", lastSeenAt: "2026-11-29T01:58:30Z" },
    ];
    const s = summarizeRecent({ ...base, devices });
    expect(s.lastConnection).toEqual({ at: "2026-11-29T01:58:30Z", browser: "firefox" });
    expect(s.activeNow).toBe(true);
    expect(summarizeRecent({ ...base, devices, now: new Date("2026-11-29T02:10:00Z") }).activeNow).toBe(false);
    expect(summarizeRecent(base).lastConnection).toBeNull();
  });

  it("Overrides and blocked attempts", () => {
    const s = summarizeRecent({
      ...base,
      overrides: { "vnexpress.net": "education" },
      blocks: [
        { domain: "tiktok.com", at: "2026-11-29T01:00:00Z" },
        { domain: "roblox.com", at: "2026-11-29T00:00:00Z" },
        { domain: "tiktok.com", at: "2026-11-28T15:00:00Z" },
        { domain: "tiktok.com", at: "2026-11-28T13:00:00Z" },
      ],
    });
    expect(s.topSites[0]).toEqual({ domain: "vnexpress.net", seconds: 180, category: "education" });
    expect(s.byCategory.education).toBe(180);
    expect(s.blocked).toEqual([
      { domain: "tiktok.com", count: 2 },
      { domain: "roblox.com", count: 1 },
    ]);
  });
});

describe("summarizeRecent edge cases", () => {
  it("ignores rows and blocks after now, fills missing seconds, sorts ties by name", () => {
    const s = summarizeRecent({
      ...base,
      timeline: [
        { day: "2026-11-29", minuteOfDay: 560, domains: ["future.example"], seconds: [60] },
        { day: "2026-11-29", minuteOfDay: 470, domains: ["b.example", "a.example", "gap.example"], seconds: [30, 30] },
      ],
      blocks: [
        { domain: "zeta.example", at: "2026-11-29T01:00:00Z" },
        { domain: "alpha.example", at: "2026-11-29T01:00:00Z" },
        { domain: "later.example", at: "2026-11-29T03:00:00Z" },
      ],
      devices: [{ browser: "chrome", lastSeenAt: null }],
    });
    expect(s.topSites.map((t) => t.domain)).toEqual(["a.example", "b.example", "gap.example"]);
    expect(s.topSites.find((t) => t.domain === "gap.example")?.seconds).toBe(0);
    expect(s.activeSeconds).toBe(60);
    expect(s.blocked.map((b) => b.domain)).toEqual(["alpha.example", "zeta.example"]);
    expect(s.lastConnection).toBeNull();
    expect(s.activeNow).toBe(false);
  });
});

type Op = [string, unknown[]];

function fakeClient(failOn?: string, override: Record<string, unknown[]> = {}) {
  const calls: { target: string; ops: Op[] }[] = [];
  const answers: Record<string, unknown[]> = {
    children: [{ id: "child-1", name: "Max" }],
    devices: [{ id: "dev-1", child_id: "child-1", browser: "firefox", last_seen_at: "2026-11-29T01:58:30Z" }],
    domain_categories: [],
    block_events: [],
    "rpc:usage_timeline": [],
    ...override,
  };
  const chain = (target: string) => {
    const call = { target, ops: [] as Op[] };
    calls.push(call);
    const c: Record<string, unknown> = {
      then: (ok: (v: unknown) => unknown, ko?: (e: unknown) => unknown) =>
        Promise.resolve(failOn === target ? { data: null, error: { message: "boom" } } : { data: answers[target] ?? [], error: null }).then(ok, ko),
    };
    for (const m of ["select", "order", "range", "in", "gt", "eq"]) {
      c[m] = (...args: unknown[]) => {
        call.ops.push([m, args]);
        return c;
      };
    }
    return { c, call };
  };
  const client = {
    from: (table: string) => chain(table).c,
    rpc: (name: string, args: unknown) => {
      const { c, call } = chain(`rpc:${name}`);
      call.ops.push(["args", [args]]);
      return c;
    },
  };
  return { client: client as unknown as SupabaseClient, calls };
}

describe("loadRecentActivity", () => {
  it("Reads both days and fails closed", async () => {
    const { client, calls } = fakeClient();
    const result = await loadRecentActivity(client, TZ, NOW);
    expect(result.status).toBe("ok");
    const days = calls.filter((c) => c.target === "rpc:usage_timeline").map((c) => (c.ops.find(([m]) => m === "args")?.[1][0] as { day: string }).day);
    expect(days.sort()).toEqual(["2026-11-28", "2026-11-29"]);
    const blocks = calls.find((c) => c.target === "block_events");
    expect(blocks?.ops).toContainEqual(["gt", ["at", "2026-11-28T14:00:00.000Z"]]);
    expect(blocks?.ops).toContainEqual(["in", ["device_id", ["dev-1"]]]);
    for (const c of calls) expect(c.ops.some(([m]) => m === "range"), c.target).toBe(true);
    if (result.status === "ok") expect(result.children[0]?.lastConnection?.browser).toBe("firefox");

    const noDevices = fakeClient(undefined, { devices: [] });
    const lonely = await loadRecentActivity(noDevices.client, TZ, NOW);
    expect(lonely.status).toBe("ok");
    expect(noDevices.calls.some((c) => c.target === "block_events")).toBe(false);

    const mixed = fakeClient(undefined, {
      domain_categories: [
        { domain: "vnexpress.net", category: "games", family_id: "fam-1" },
        { domain: "VNExpress.net", category: "education", family_id: null },
      ],
      "rpc:usage_timeline": [
        { minute_of_day: 480, domains: ["vnexpress.net"], seconds: [60] },
        { minute_of_day: 481, domains: null, seconds: null },
      ],
    });
    const result2 = await loadRecentActivity(mixed.client, TZ, NOW);
    if (result2.status !== "ok") throw new Error("expected ok");
    expect(result2.children[0]?.topSites[0]).toEqual({ domain: "vnexpress.net", seconds: 60, category: "games" });

    for (const failOn of ["children", "devices", "domain_categories", "block_events", "rpc:usage_timeline"]) {
      expect((await loadRecentActivity(fakeClient(failOn).client, TZ, NOW)).status, failOn).toBe("error");
    }
  });
});

describe("onlineSummary", () => {
  const child = (name: string, activeNow: boolean) => ({ name, activeNow });
  it("Overview status line", () => {
    expect(onlineSummary([child("Max", true)])).toBe("Max is online now.");
    expect(onlineSummary([child("Max", true), child("Leo", false), child("Mia", true)])).toBe("Max and Mia are online now.");
    expect(onlineSummary([child("A", true), child("B", true), child("C", true)])).toBe("A, B and C are online now.");
    expect(onlineSummary([child("Max", false)])).toBe("No one is online right now.");
    expect(onlineSummary([])).toBeNull();
  });
});

describe("recent activity with custom categories", () => {
  const NEWSY = "0b6e3c4e-1f0a-4c55-9d1a-2f3b4c5d6e7f";

  it("A site in a custom category counts under the custom category", () => {
    const s = summarizeRecent({ ...base, overrides: { "vnexpress.net": NEWSY } });
    expect(s.topSites[0]).toEqual({ domain: "vnexpress.net", seconds: 180, category: NEWSY });
    expect(s.byCategory[NEWSY]).toBe(180);
    expect(s.byCategory.news).toBe(0);
  });

  it("Load reads the family's categories and their sites, and fails closed", async () => {
    const f = fakeClient(undefined, {
      domain_categories: [{ domain: "vnexpress.net", category: "other", family_id: "fam-1", custom_category_id: NEWSY }],
      family_categories: [{ id: NEWSY, name: "Reading" }],
      "rpc:usage_timeline": [{ minute_of_day: 480, domains: ["vnexpress.net"], seconds: [60] }],
    });
    const result = await loadRecentActivity(f.client, TZ, NOW);
    if (result.status !== "ok") throw new Error("expected ok");
    expect(result.custom).toEqual([{ id: NEWSY, name: "Reading" }]);
    expect(result.children[0]?.topSites[0]?.category).toBe(NEWSY);
    expect(f.calls.find((c) => c.target === "family_categories")?.ops.some(([m]) => m === "range")).toBe(true);
    expect((await loadRecentActivity(fakeClient("family_categories").client, TZ, NOW)).status).toBe("error");
  });
});
