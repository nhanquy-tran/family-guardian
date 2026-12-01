import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { createDigestSource } from "./supabase-store";

type Row = Record<string, unknown>;
type Filter = (row: Row) => boolean;

// In-memory client: honours in/eq/gte/lt like PostgREST, so the store must ask for the period itself.
function fakeClient(tables: Record<string, Row[]>, failTable?: string) {
  return {
    from(table: string) {
      const filters: Filter[] = [];
      const builder: Record<string, unknown> = {};
      const chain = () => builder;
      const time = (v: unknown) => Date.parse(String(v));
      builder.select = chain;
      builder.order = chain;
      builder.eq = (col: string, v: unknown) => (filters.push((r) => r[col] === v), builder);
      builder.in = (col: string, vs: unknown[]) => (filters.push((r) => vs.includes(r[col])), builder);
      builder.gte = (col: string, v: unknown) => (filters.push((r) => time(r[col]) >= time(v)), builder);
      builder.lt = (col: string, v: unknown) => (filters.push((r) => time(r[col]) < time(v)), builder);
      builder.then = (resolve: (v: unknown) => void) =>
        resolve(
          table === failTable
            ? { data: null, error: { message: "boom" } }
            : { data: (tables[table] ?? []).filter((r) => filters.every((f) => f(r))), error: null },
        );
      return builder;
    },
  } as unknown as SupabaseClient;
}

const devices = [
  { id: "d1", child_id: "c-mia", browser: "firefox", os: "Windows" },
  { id: "d2", child_id: "c-mia", browser: "chrome", os: "Windows" },
  { id: "d3", child_id: "c-leo", browser: "edge", os: "Windows" },
];
const START = "2026-11-17T00:00:00.000Z";
const END = "2026-11-18T00:00:00.000Z";

describe("createDigestSource site access", () => {
  it("Store reads the family's incidents in the period", async () => {
    const incidents = [
      { device_id: "d1", started_at: "2026-11-16T23:00:00.000Z", resolved_at: "2026-11-16T23:30:00.000Z" }, // before
      { device_id: "d2", started_at: "2026-11-17T13:00:00.000Z", resolved_at: null }, // inside
      { device_id: "d3", started_at: "2026-11-18T01:00:00.000Z", resolved_at: null }, // after
    ];
    const source = createDigestSource(fakeClient({ devices, site_access_incidents: incidents }));
    const found = await source.listSiteAccessIncidents(["c-mia", "c-leo"], START, END);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ childId: "c-mia", os: "Windows", startedAt: "2026-11-17T13:00:00.000Z", resolvedAt: null });
    expect(found[0]!.browser).toMatch(/chrome/i);

    const broken = createDigestSource(fakeClient({ devices, site_access_incidents: incidents }, "site_access_incidents"));
    await expect(broken.listSiteAccessIncidents(["c-mia"], START, END)).rejects.toBeDefined();
  });
});

describe("createDigestSource categories", () => {
  const VIDEOS = "0b6e3c4e-1f0a-4c55-9d1a-2f3b4c5d6e7f";
  const tables: Record<string, Row[]> = {
    domain_categories: [
      { domain: "youtube.com", category: "entertainment", family_id: null, custom_category_id: null },
      { domain: "youtube.com", category: "other", family_id: "fam-a", custom_category_id: VIDEOS },
      { domain: "roblox.com", category: "education", family_id: "fam-b", custom_category_id: null },
    ],
    family_categories: [
      { id: VIDEOS, name: "School videos", family_id: "fam-a" },
      { id: "other-family", name: "Not mine", family_id: "fam-b" },
    ],
  };
  // Honours the family filter the service-role store must send, and paging.
  const client = (failTable?: string) =>
    ({
      from(table: string) {
        const filters: Filter[] = [];
        let range: [number, number] | null = null;
        const builder: Record<string, unknown> = {};
        builder.select = () => builder;
        builder.order = () => builder;
        builder.eq = (col: string, v: unknown) => (filters.push((r) => r[col] === v), builder);
        builder.or = (expr: string) => {
          const family = /family_id\.eq\.([^,]+)/.exec(expr)?.[1];
          filters.push((r) => r.family_id === null || r.family_id === family);
          return builder;
        };
        builder.range = (a: number, b: number) => ((range = [a, b]), builder);
        builder.then = (resolve: (v: unknown) => void) => {
          if (table === failTable) return resolve({ data: null, error: { message: "boom" } });
          const rows = (tables[table] ?? []).filter((r) => filters.every((f) => f(r)));
          resolve({ data: range ? rows.slice(range[0], range[1] + 1) : rows, error: null });
        };
        return builder;
      },
    }) as unknown as SupabaseClient;

  it("Store reads only the family's overrides and categories", async () => {
    const source = createDigestSource(client());
    const result = await source.listCategories?.("fam-a");
    expect(result).toEqual({ overrides: { "youtube.com": VIDEOS }, custom: [{ id: VIDEOS, name: "School videos" }] });
    for (const table of ["domain_categories", "family_categories"]) {
      await expect(createDigestSource(client(table)).listCategories?.("fam-a"), table).rejects.toBeDefined();
    }
  });
});
