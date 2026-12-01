import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { loadTodayLimits, summarizeLimits } from "./today-limits";

const NOW = new Date("2026-11-30T03:00:00Z");

describe("summarizeLimits", () => {
  it("Usage counted per limited category", () => {
    const rows = summarizeLimits(
      [
        { category: "social", minutesPerDay: 30 },
        { category: "games", minutesPerDay: 60 },
      ],
      [
        { domain: "roblox.com", seconds: 1320 },
        { domain: "youtube.com", seconds: 600 },
        { domain: "example.com", seconds: 1800 },
      ],
      { "example.com": "social" },
    );
    expect(rows).toEqual([
      { category: "social", minutesPerDay: 30, usedSeconds: 1800, reached: true },
      { category: "games", minutesPerDay: 60, usedSeconds: 1320, reached: false },
    ]);
  });

  it("orders rows by the category list and starts at zero", () => {
    const rows = summarizeLimits(
      [
        { category: "games", minutesPerDay: 60 },
        { category: "entertainment", minutesPerDay: 90 },
      ],
      [],
      {},
    );
    expect(rows.map((r) => r.category)).toEqual(["entertainment", "games"]);
    expect(rows.every((r) => r.usedSeconds === 0 && !r.reached)).toBe(true);
  });
});

type Op = [string, unknown[]];

function fakeClient(failOn?: string, override: Record<string, unknown> = {}) {
  const calls: { target: string; ops: Op[] }[] = [];
  const answers: Record<string, unknown> = {
    families: { timezone: "Asia/Ho_Chi_Minh" },
    children: [
      { id: "c1", name: "Leo", allowed_start: "07:00", allowed_end: "21:30" },
      { id: "c2", name: "Mia", allowed_start: null, allowed_end: null },
    ],
    child_category_limits: [{ child_id: "c1", category: "games", minutes_per_day: 60 }],
    domain_categories: [
      { domain: "example.com", category: "games", family_id: null },
      { domain: "example.com", category: "news", family_id: "f1" },
    ],
    "rpc:usage_by_day": [
      { day: "2026-11-30", domain: "roblox.com", seconds: 1500 },
      { day: "2026-11-30", domain: "example.com", seconds: 900 },
      { day: "2026-11-29", domain: "roblox.com", seconds: 9000 },
    ],
    ...override,
  };
  const chain = (target: string) => {
    const call = { target, ops: [] as Op[] };
    calls.push(call);
    const settle = () =>
      Promise.resolve(failOn === target ? { data: null, error: { message: "boom" } } : { data: answers[target] ?? [], error: null });
    const c: Record<string, unknown> = {
      then: (ok: (v: unknown) => unknown, ko?: (e: unknown) => unknown) => settle().then(ok, ko),
      maybeSingle: () => {
        call.ops.push(["maybeSingle", []]);
        return settle();
      },
    };
    for (const m of ["select", "order", "range", "in", "eq", "limit"]) {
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

describe("loadTodayLimits", () => {
  it("Family timezone and paged reads", async () => {
    const { client, calls } = fakeClient();
    const result = await loadTodayLimits(client, "Europe/Zurich", NOW);
    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;

    const rpc = calls.filter((c) => c.target === "rpc:usage_by_day");
    expect(rpc).toHaveLength(1);
    expect(rpc[0]?.ops.find(([m]) => m === "args")?.[1][0]).toEqual({ child_id: "c1", tz: "Asia/Ho_Chi_Minh", days: 1 });
    for (const call of calls.filter((c) => c.target !== "families")) {
      expect(call.ops.some(([m]) => m === "range"), call.target).toBe(true);
    }

    const [leo, mia] = result.children;
    expect(leo).toEqual({
      childId: "c1",
      name: "Leo",
      allowedHours: { start: "07:00", end: "21:30" },
      // Only today's rows; example.com is news for this family, so it does not count.
      rows: [{ category: "games", minutesPerDay: 60, usedSeconds: 1500, reached: false }],
    });
    expect(mia).toEqual({ childId: "c2", name: "Mia", allowedHours: null, rows: [] });
  });

  it("uses the page timezone when the family has none", async () => {
    const { client, calls } = fakeClient(undefined, { families: null });
    await loadTodayLimits(client, "Europe/Zurich", NOW);
    const rpc = calls.find((c) => c.target === "rpc:usage_by_day");
    expect(rpc?.ops.find(([m]) => m === "args")?.[1][0]).toMatchObject({ tz: "Europe/Zurich" });
  });

  it("A failed read fails closed", async () => {
    for (const target of ["children", "child_category_limits", "domain_categories", "rpc:usage_by_day", "families"]) {
      const { client } = fakeClient(target);
      expect(await loadTodayLimits(client, "Europe/Zurich", NOW), target).toEqual({ status: "error" });
    }
  });

  it("fails closed when a call throws", async () => {
    const client = {
      from: () => {
        throw new Error("network");
      },
    } as unknown as SupabaseClient;
    expect(await loadTodayLimits(client, "Europe/Zurich", NOW)).toEqual({ status: "error" });
  });
});

describe("today's limits on custom categories", () => {
  const VIDEOS = "0b6e3c4e-1f0a-4c55-9d1a-2f3b4c5d6e7f";

  it("A custom limit counts the sites in the custom category, after the built-in rows", () => {
    const rows = summarizeLimits(
      [
        { category: VIDEOS, minutesPerDay: 30 },
        { category: "entertainment", minutesPerDay: 60 },
      ],
      [
        { domain: "youtube.com", seconds: 1200 },
        { domain: "netflix.com", seconds: 300 },
      ],
      { "youtube.com": VIDEOS },
    );
    expect(rows).toEqual([
      { category: "entertainment", minutesPerDay: 60, usedSeconds: 300, reached: false },
      { category: VIDEOS, minutesPerDay: 30, usedSeconds: 1200, reached: false },
    ]);
  });

  it("Load reads custom limits and names with paged reads, and fails closed", async () => {
    const { client, calls } = fakeClient(undefined, {
      child_category_limits: [],
      child_custom_category_limits: [{ child_id: "c2", category_id: VIDEOS, minutes_per_day: 30 }],
      family_categories: [{ id: VIDEOS, name: "School videos" }],
      domain_categories: [{ domain: "roblox.com", category: "other", family_id: "f1", custom_category_id: VIDEOS }],
    });
    const result = await loadTodayLimits(client, "Europe/Zurich", NOW);
    if (result.status !== "ok") throw new Error("expected ok");
    expect(result.custom).toEqual([{ id: VIDEOS, name: "School videos" }]);
    expect(result.children[1]?.rows).toEqual([{ category: VIDEOS, minutesPerDay: 30, usedSeconds: 1500, reached: false }]);
    for (const table of ["child_custom_category_limits", "family_categories"]) {
      expect(calls.find((c) => c.target === table)?.ops.some(([m]) => m === "range"), table).toBe(true);
    }
    for (const target of ["child_custom_category_limits", "family_categories"]) {
      expect(await loadTodayLimits(fakeClient(target).client, "Europe/Zurich", NOW), target).toEqual({ status: "error" });
    }
  });
});
