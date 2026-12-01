import { SEED_CATEGORIES } from "@fg/shared";
import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { buildCategoryMap, describeDomain, loadCategoryMap, type MapInput } from "./category-map";

const FAMILY: MapInput["familyOverrides"] = [
  { id: "ov-1", domain: "vnexpress.net", category: "education" },
  { id: "ov-2", domain: "youtube.com", category: "education" },
];

describe("buildCategoryMap", () => {
  it("Built-in, changed, unlisted and visited rows", () => {
    const rows = buildCategoryMap({
      globalOverrides: {},
      familyOverrides: FAMILY,
      visited: ["vnexpress.net", "kidsite.example", "m.youtube.com"],
    });
    const row = (domain: string) => rows.find((r) => r.domain === domain);

    expect(row("vnexpress.net")).toEqual({
      domain: "vnexpress.net",
      category: "education",
      builtIn: "news",
      source: "family",
      override: { id: "ov-1", domain: "vnexpress.net" },
      visited: true,
    });
    expect(row("m.youtube.com")).toMatchObject({
      category: "education",
      builtIn: "entertainment",
      source: "family",
      override: { id: "ov-2", domain: "youtube.com" },
    });
    expect(row("kidsite.example")).toMatchObject({ category: "other", builtIn: "other", source: "unlisted", visited: true, override: null });
    expect(row("roblox.com")).toMatchObject({ category: "games", source: "built-in", visited: false });
    for (const host of Object.keys(SEED_CATEGORIES)) expect(row(host), host).toBeDefined();

    expect(rows.slice(0, 3).map((r) => r.domain).sort()).toEqual(["kidsite.example", "m.youtube.com", "vnexpress.net"]);
    const rest = rows.slice(3).map((r) => r.domain);
    expect(rest).toEqual([...rest].sort());
    expect(new Set(rows.map((r) => r.domain)).size).toBe(rows.length);
  });

  it("Global overrides count as built-in", () => {
    expect(describeDomain("chess.com", { globalOverrides: { "chess.com": "education" }, familyOverrides: [], visited: [] })).toMatchObject({
      category: "education",
      builtIn: "education",
      source: "built-in",
    });
  });
});

type Op = [string, unknown[]];

function fakeClient(opts: { categoriesPages: unknown[][]; failOn?: string }) {
  const calls: { target: string; ops: Op[] }[] = [];
  let categoriesPage = 0;
  const chain = (target: string, answer: () => { data: unknown; error: unknown }) => {
    const call = { target, ops: [] as Op[] };
    calls.push(call);
    const c: Record<string, unknown> = {
      then: (ok: (v: unknown) => unknown, ko?: (e: unknown) => unknown) => Promise.resolve(answer()).then(ok, ko),
    };
    for (const m of ["select", "not", "order", "range", "eq"]) {
      c[m] = (...args: unknown[]) => {
        call.ops.push([m, args]);
        return c;
      };
    }
    return c;
  };
  const fail = (t: string) => (opts.failOn === t ? { data: null, error: { message: "boom" } } : null);
  const client = {
    from: (table: string) =>
      chain(table, () => {
        const f = fail(table);
        if (f) return f;
        if (table === "children") return { data: [{ id: "child-1" }], error: null };
        const page = opts.categoriesPages[categoriesPage] ?? [];
        categoriesPage += 1;
        return { data: page, error: null };
      }),
    rpc: (name: string, args: unknown) => {
      const c = chain(`rpc:${name}`, () => fail("usage_by_day") ?? { data: [{ day: "2026-11-29", domain: "kidsite.example", seconds: 60 }], error: null });
      calls[calls.length - 1]?.ops.push(["args", [args]]);
      return c;
    },
  };
  return { client: client as unknown as SupabaseClient, calls };
}

describe("loadCategoryMap", () => {
  const fullPage = Array.from({ length: 1000 }, (_, i) => ({ id: `g${i}`, domain: `site${i}.example`, category: "games", family_id: null }));
  const lastPage = [
    { id: "ov-1", domain: "vnexpress.net", category: "education", family_id: "fam-1" },
    { id: "g-x", domain: "chess.com", category: "education", family_id: null },
  ];

  it("Loader pages and fails closed", async () => {
    const { client, calls } = fakeClient({ categoriesPages: [fullPage, lastPage] });
    const result = await loadCategoryMap(client, "Asia/Ho_Chi_Minh");
    expect(result.ok).toBe(true);
    const ranges = calls.filter((c) => c.target === "domain_categories").map((c) => c.ops.find(([m]) => m === "range")?.[1]);
    expect(ranges).toEqual([
      [0, 999],
      [1000, 1999],
    ]);
    const rpc = calls.find((c) => c.target === "rpc:usage_by_day");
    expect(rpc?.ops.find(([m]) => m === "args")?.[1]).toEqual([{ child_id: "child-1", tz: "Asia/Ho_Chi_Minh", days: 7 }]);
    if (result.ok) {
      expect(result.rows.find((r) => r.domain === "kidsite.example")?.visited).toBe(true);
      expect(result.rows.find((r) => r.domain === "vnexpress.net")?.source).toBe("family");
      expect(result.rows.find((r) => r.domain === "chess.com")?.builtIn).toBe("education");
    }

    for (const failOn of ["domain_categories", "children", "usage_by_day"]) {
      const broken = fakeClient({ categoriesPages: [lastPage], failOn });
      expect((await loadCategoryMap(broken.client, "UTC")).ok, failOn).toBe(false);
    }
  });
});

describe("The category map checks and moves service hostnames", () => {
  it("docs.google.com on the map", () => {
    const google = { id: "ov-g", domain: "google.com", category: "games" as const };
    const docs = { id: "ov-d", domain: "docs.google.com", category: "education" as const };
    const input = (familyOverrides: MapInput["familyOverrides"]): MapInput => ({ globalOverrides: {}, familyOverrides, visited: [] });
    expect(describeDomain("docs.google.com", input([]))).toMatchObject({ category: "productivity", source: "built-in" });
    expect(describeDomain("docs.google.com", input([google]))).toMatchObject({
      category: "games",
      builtIn: "productivity",
      source: "family",
      override: { id: "ov-g", domain: "google.com" },
    });
    expect(describeDomain("docs.google.com", input([google, docs]))).toMatchObject({
      category: "education",
      source: "family",
      override: { id: "ov-d", domain: "docs.google.com" },
    });
  });
});

describe("School hosts are built-in on the category map", () => {
  it("Visited school site", () => {
    expect(describeDomain("vinschool.edu.vn", { globalOverrides: {}, familyOverrides: [], visited: [] })).toMatchObject({
      category: "education",
      builtIn: "education",
      source: "built-in",
    });
  });
});

describe("category map with custom categories", () => {
  const VIDEOS = "0b6e3c4e-1f0a-4c55-9d1a-2f3b4c5d6e7f";

  it("A site moved into a custom category shows it as the family's change", () => {
    const row = describeDomain("m.youtube.com", {
      globalOverrides: {},
      familyOverrides: [{ id: "ov-9", domain: "youtube.com", category: VIDEOS }],
      visited: [],
    });
    expect(row).toMatchObject({ category: VIDEOS, builtIn: "entertainment", source: "family", override: { id: "ov-9", domain: "youtube.com" } });
  });

  it("Loader resolves custom rows and returns the family's categories", async () => {
    const { client, calls } = fakeClient({
      categoriesPages: [
        [{ id: "ov-9", domain: "youtube.com", category: "other", family_id: "fam-1", custom_category_id: VIDEOS }],
        [{ id: VIDEOS, name: "School videos" }],
      ],
    });
    const result = await loadCategoryMap(client, "UTC");
    if (!result.ok) throw new Error("expected ok");
    expect(result.rows.find((r) => r.domain === "youtube.com")?.category).toBe(VIDEOS);
    expect(result.custom).toEqual([{ id: VIDEOS, name: "School videos" }]);
    expect(calls.find((c) => c.target === "family_categories")?.ops.some(([m]) => m === "range")).toBe(true);
    const broken = fakeClient({ categoriesPages: [[]], failOn: "family_categories" });
    expect((await loadCategoryMap(broken.client, "UTC")).ok).toBe(false);
  });
});
