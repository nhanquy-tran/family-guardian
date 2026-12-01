import { describe, expect, it, vi } from "vitest";
import { createHeartbeatStore, createRulesStore } from "./supabase-store";

type Client = Parameters<typeof createHeartbeatStore>[0];

function fakeClient(result: unknown = { data: null, error: null }) {
  const maybeSingle = vi.fn().mockResolvedValue(result);
  const eq = vi.fn().mockReturnValue({ maybeSingle });
  const select = vi.fn().mockReturnValue({ eq });
  const upsert = vi.fn().mockResolvedValue({ error: null });
  const from = vi.fn().mockReturnValue({ select, upsert });
  return { client: { from } as unknown as Client, from, select, eq, upsert };
}

describe("createHeartbeatStore", () => {
  it("Store upserts on the primary key", async () => {
    const f = fakeClient();
    const rows = [{ device_id: "dev-1", minute_utc: "2026-11-17T10:03:00.000Z", domain: "youtube.com", seconds: 40 }];
    await createHeartbeatStore(f.client).upsertUsage(rows);
    expect(f.from).toHaveBeenCalledWith("usage_minutes");
    expect(f.upsert).toHaveBeenCalledWith(rows, { onConflict: "device_id,minute_utc,domain" });
  });

  it("Patch includes site access", async () => {
    const eq = vi.fn().mockResolvedValue({ error: null });
    const update = vi.fn().mockReturnValue({ eq });
    const from = vi.fn().mockReturnValue({ update });
    const patch = {
      last_seen_at: "2026-11-17T10:05:30.000Z",
      browser: "edge",
      extension_version: "0.3.0",
      site_access: false,
    };
    await createHeartbeatStore({ from } as unknown as Client).updateDevice("dev-1", patch);
    expect(from).toHaveBeenCalledWith("devices");
    expect(update).toHaveBeenCalledWith(patch);
    expect(eq).toHaveBeenCalledWith("id", "dev-1");

    const failing = vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: { message: "boom" } }) });
    const bad = { from: vi.fn().mockReturnValue({ update: failing }) } as unknown as Client;
    await expect(createHeartbeatStore(bad).updateDevice("dev-1", patch)).rejects.toBeDefined();
  });

  it("Store finds device with rules version", async () => {
    const f = fakeClient({ data: { id: "dev-1", children: { rules_version: 7 } }, error: null });
    expect(await createHeartbeatStore(f.client).findDevice("h")).toEqual({ deviceId: "dev-1", rulesVersion: 7 });
    expect(f.from).toHaveBeenCalledWith("devices");
    expect(f.eq).toHaveBeenCalledWith("token_hash", "h");

    const none = fakeClient({ data: null, error: null });
    expect(await createHeartbeatStore(none.client).findDevice("h")).toBeNull();
  });
});

describe("createRulesStore hours", () => {
  const hoursRow = (start: string | null, end: string | null) => ({
    data: {
      child_id: "child-1",
      children: { family_id: "fam-1", rules_version: 3, allowed_start: start, allowed_end: end, families: { timezone: "UTC" } },
    },
    error: null,
  });

  it("Store maps the columns", async () => {
    const set = await createRulesStore(fakeClient(hoursRow("07:00", "21:00")).client).findChild("h");
    expect(set).toMatchObject({ allowedHours: { start: "07:00", end: "21:00" } });
    const unset = await createRulesStore(fakeClient(hoursRow(null, null)).client).findChild("h");
    expect(unset).toMatchObject({ allowedHours: null });
    const broken = fakeClient({ data: null, error: { message: "boom" } });
    await expect(createRulesStore(broken.client).findChild("h")).rejects.toBeDefined();
  });
});

describe("createRulesStore", () => {
  it("Store maps rows", async () => {
    const device = {
      data: { child_id: "child-1", children: { family_id: "fam-1", rules_version: 3, families: { timezone: "Asia/Ho_Chi_Minh" } } },
      error: null,
    };
    const f = fakeClient(device);
    expect(await createRulesStore(f.client).findChild("h")).toMatchObject({
      childId: "child-1",
      familyId: "fam-1",
      rulesVersion: 3,
      timezone: "Asia/Ho_Chi_Minh",
    });

    const eq = vi.fn().mockResolvedValue({ data: [{ category: "games", minutes_per_day: 60 }], error: null });
    const select = vi.fn().mockReturnValue({ eq });
    const from = vi.fn().mockReturnValue({ select });
    const store = createRulesStore({ from } as unknown as Client);
    expect(await store.listLimits("child-1")).toEqual([{ category: "games", minutesPerDay: 60 }]);
    expect(from).toHaveBeenCalledWith("child_category_limits");
    expect(eq).toHaveBeenCalledWith("child_id", "child-1");

    const failing = vi.fn().mockResolvedValue({ data: null, error: { message: "boom" } });
    const bad = createRulesStore({ from: () => ({ select: () => ({ eq: failing }) }) } as unknown as Client);
    await expect(bad.listLimits("child-1")).rejects.toBeDefined();
  });

  it("Store reads custom categories, limits and blocks", async () => {
    const VIDEOS = "0b6e3c4e-1f0a-4c55-9d1a-2f3b4c5d6e7f";
    const results: Record<string, unknown[]> = {
      family_categories: [{ id: VIDEOS, name: "School videos" }],
      child_custom_category_limits: [{ category_id: VIDEOS, minutes_per_day: 30 }],
      child_custom_category_blocks: [{ category_id: VIDEOS }],
    };
    const calls: unknown[][] = [];
    const from = vi.fn((table: string) => {
      const builder: Record<string, unknown> = {};
      for (const name of ["select", "eq", "order"]) {
        builder[name] = (...args: unknown[]) => {
          calls.push([table, name, ...args]);
          return builder;
        };
      }
      builder["limit"] = async () => ({ data: results[table], error: null });
      return builder;
    });
    const store = createRulesStore({ from } as unknown as Client);
    expect(await store.listCustomCategories?.("fam-1")).toEqual([{ id: VIDEOS, name: "School videos" }]);
    expect(await store.listCustomLimits?.("child-1")).toEqual([{ id: VIDEOS, minutesPerDay: 30 }]);
    expect(await store.listCustomBlocks?.("child-1")).toEqual([VIDEOS]);
    expect(calls).toContainEqual(["family_categories", "eq", "family_id", "fam-1"]);
    expect(calls).toContainEqual(["child_custom_category_limits", "eq", "child_id", "child-1"]);
    expect(calls).toContainEqual(["child_custom_category_blocks", "eq", "child_id", "child-1"]);

    const failing = createRulesStore({
      from: () => ({ select: () => ({ eq: () => ({ order: () => ({ order: () => ({ limit: async () => ({ data: null, error: { message: "boom" } }) }) }), limit: async () => ({ data: null, error: { message: "boom" } }) }) }) }),
    } as unknown as Client);
    await expect(failing.listCustomCategories?.("fam-1")).rejects.toBeDefined();
    await expect(failing.listCustomLimits?.("child-1")).rejects.toBeDefined();
    await expect(failing.listCustomBlocks?.("child-1")).rejects.toBeDefined();
  });
});

describe("otherUsage store method", () => {
  type Seen = { table: string; calls: unknown[][] };
  type Override = { family_id: string | null; domain: string; category: string; custom_category_id?: string | null };
  const OVERRIDES: Override[] = [
    { family_id: "fam-1", domain: "roblox.com", category: "education" },
    { family_id: "fam-2", domain: "youtube.com", category: "games" },
  ];
  const USAGE = [
    { day: "2026-11-17", domain: "roblox.com", seconds: 300 },
    { day: "2026-11-17", domain: "youtube.com", seconds: 60 },
    { day: "2026-11-17", domain: null, seconds: 0 },
  ];

  function client(opts: { rpcError?: boolean; rows?: unknown[]; overrides?: Override[] } = {}) {
    const seen: Seen[] = [];
    const rpc = vi.fn(async (name: string, _args: unknown) => {
      if (name !== "device_other_usage" || opts.rpcError) return { data: null, error: { message: "boom" } };
      return { data: opts.rows ?? USAGE, error: null };
    });
    const from = vi.fn((table: string) => {
      const entry: Seen = { table, calls: [] };
      seen.push(entry);
      const builder: Record<string, unknown> = {};
      for (const name of ["select", "eq", "or", "is", "in", "order", "limit"]) {
        builder[name] = (...args: unknown[]) => {
          entry.calls.push([name, ...args]);
          return builder;
        };
      }
      const device = {
        id: "dev-1",
        child_id: "child-1",
        family_id: "fam-1",
        children: { family_id: "fam-1", rules_version: 3, families: { timezone: "UTC" } },
      };
      builder["maybeSingle"] = async () => ({ data: device, error: null });
      builder["single"] = async () => ({ data: device, error: null });
      // Only rows of a family named in a filter come back, like the real query would.
      const page = (rangeFrom: number) => {
        const mentioned = JSON.stringify(entry.calls);
        const rows = (opts.overrides ?? OVERRIDES).filter((r) =>
          r.family_id === null ? mentioned.includes("is.null") : mentioned.includes(r.family_id),
        );
        return { data: rangeFrom === 0 ? rows : [], error: null };
      };
      builder["range"] = async (rangeFrom: number, to: number) => {
        entry.calls.push(["range", rangeFrom, to]);
        return page(rangeFrom);
      };
      builder["then"] = (resolve: (v: unknown) => void) => resolve(page(0));
      return builder;
    });
    return { client: { from, rpc } as unknown as Client, rpc, seen };
  }

  it("Store maps domains to categories", async () => {
    for (const make of [createHeartbeatStore, createRulesStore]) {
      const f = client();
      const result = await make(f.client).otherUsage("dev-1");
      // roblox.com is a family override (education) 300 s, youtube.com is entertainment by seed 60 s, null row adds 0
      expect(result).toEqual({ day: "2026-11-17", seconds: { education: 300, entertainment: 60 } });
      expect(JSON.stringify(result)).not.toContain(".com");
      expect(f.rpc).toHaveBeenCalledWith("device_other_usage", { p_device_id: "dev-1" });
      const overrides = f.seen.filter((s) => s.table === "domain_categories");
      expect(overrides.length).toBeGreaterThan(0);
      for (const s of overrides) {
        const text = JSON.stringify(s.calls);
        expect(text).toContain("fam-1");
        expect(text).not.toContain("fam-2");
        expect(text).toContain("family_id.is.null");
        expect(s.calls.some((c) => c[0] === "order")).toBe(true);
        expect(s.calls.some((c) => c[0] === "range")).toBe(true);
      }
    }
  });

  it("Store applies global overrides and the family wins", async () => {
    const usage = [{ day: "2026-11-17", domain: "kidsite.example", seconds: 120 }];
    const globalOnly = client({
      rows: usage,
      overrides: [{ family_id: null, domain: "kidsite.example", category: "games" }],
    });
    expect(await createHeartbeatStore(globalOnly.client).otherUsage("dev-1")).toEqual({
      day: "2026-11-17",
      seconds: { games: 120 },
    });

    const both = client({
      rows: usage,
      overrides: [
        { family_id: "fam-1", domain: "kidsite.example", category: "education" },
        { family_id: null, domain: "kidsite.example", category: "games" },
      ],
    });
    expect(await createRulesStore(both.client).otherUsage("dev-1")).toEqual({
      day: "2026-11-17",
      seconds: { education: 120 },
    });
  });

  it("Store counts sites in a custom category under its id only", async () => {
    const VIDEOS = "0b6e3c4e-1f0a-4c55-9d1a-2f3b4c5d6e7f";
    const f = client({
      overrides: [
        { family_id: null, domain: "youtube.com", category: "entertainment" },
        { family_id: "fam-1", domain: "youtube.com", category: "other", custom_category_id: VIDEOS } as Override,
      ],
    });
    expect(await createRulesStore(f.client).otherUsage("dev-1")).toEqual({
      day: "2026-11-17",
      seconds: { games: 300 },
      custom: { [VIDEOS]: 60 },
    });
    const selected = JSON.stringify(f.seen.filter((s) => s.table === "domain_categories").map((s) => s.calls));
    expect(selected).toContain("custom_category_id");
  });

  it("Store keeps the day when nothing was used", async () => {
    const f = client({ rows: [{ day: "2026-11-17", domain: null, seconds: 0 }] });
    expect(await createHeartbeatStore(f.client).otherUsage("dev-1")).toEqual({ day: "2026-11-17", seconds: {} });
  });

  it("Store throws on an RPC error", async () => {
    for (const make of [createHeartbeatStore, createRulesStore]) {
      await expect(make(client({ rpcError: true }).client).otherUsage("dev-1")).rejects.toBeDefined();
    }
  });
});
