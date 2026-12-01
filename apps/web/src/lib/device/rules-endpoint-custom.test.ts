import { MAX_CUSTOM_CATEGORIES, RulesResponse, type Category } from "@fg/shared";
import { describe, expect, it } from "vitest";
import { handleRules, type RulesStore } from "./rules-endpoint";
import { hashDeviceToken } from "./token";

const VIDEOS = "0b6e3c4e-1f0a-4c55-9d1a-2f3b4c5d6e7f";
const READING = "7d1c2b3a-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const GONE = "11111111-2222-4333-8444-555555555555";

type Override = { familyId: string | null; domain: string; category: Category; customCategoryId?: string | null };

function store(opts: {
  overrides?: Override[];
  rules?: { kind: "domain" | "category"; value: string }[];
  custom?: { id: string; name: string }[];
  customLimits?: { id: string; minutesPerDay: number }[];
  customBlocks?: string[];
  other?: unknown;
  throwIn?: "listCustomCategories" | "listCustomLimits" | "listCustomBlocks";
}): RulesStore {
  const maybeThrow = (name: string) => {
    if (opts.throwIn === name) throw new Error("db down");
  };
  return {
    findChild: async (hash) =>
      hash === hashDeviceToken("tok-1")
        ? { deviceId: "dev-1", childId: "child-1", familyId: "fam-1", rulesVersion: 4, timezone: "UTC", allowedHours: null }
        : null,
    listRules: async () => opts.rules ?? [],
    listCategoryOverrides: async () => opts.overrides ?? [],
    listLimits: async () => [{ category: "games", minutesPerDay: 60 }],
    otherUsage: async () => (opts.other ?? null) as Awaited<ReturnType<RulesStore["otherUsage"]>>,
    listCustomCategories: async () => {
      maybeThrow("listCustomCategories");
      return opts.custom ?? [];
    },
    listCustomLimits: async () => {
      maybeThrow("listCustomLimits");
      return opts.customLimits ?? [];
    },
    listCustomBlocks: async () => {
      maybeThrow("listCustomBlocks");
      return opts.customBlocks ?? [];
    },
  };
}

const call = (s: RulesStore) => handleRules({ authorization: "Bearer tok-1", store: s });

const overrides: Override[] = [
  { familyId: null, domain: "youtube.com", category: "entertainment" },
  { familyId: "fam-1", domain: "youtube.com", category: "other", customCategoryId: VIDEOS },
  { familyId: "fam-1", domain: "vimeo.com", category: "other", customCategoryId: VIDEOS },
  { familyId: "fam-1", domain: "goodreads.com", category: "other", customCategoryId: READING },
  { familyId: "fam-1", domain: "stale.test", category: "other", customCategoryId: GONE },
  { familyId: "fam-1", domain: "roblox.com", category: "education" },
];
const custom = [
  { id: VIDEOS, name: "School videos" },
  { id: READING, name: "Reading" },
];

describe("rules API custom categories", () => {
  it("Custom categories, overrides and limits go in the new fields only", async () => {
    const res = await call(store({ overrides, custom, customLimits: [{ id: VIDEOS, minutesPerDay: 30 }, { id: GONE, minutesPerDay: 10 }] }));
    expect(res.status).toBe(200);
    const body = RulesResponse.parse(res.body);
    expect(body.customCategories).toEqual(custom);
    expect(body.customOverrides).toEqual({ "youtube.com": VIDEOS, "vimeo.com": VIDEOS, "goodreads.com": READING });
    expect(body.customLimits).toEqual([{ id: VIDEOS, minutesPerDay: 30 }]);
    expect(body.limits).toEqual([{ category: "games", minutesPerDay: 60 }]);
    expect(body.categoryOverrides).toEqual({ "youtube.com": "entertainment", "roblox.com": "education" });
    expect(JSON.stringify(body.categoryOverrides)).not.toContain(VIDEOS);
  });

  it("A blocked custom category is expanded into domains", async () => {
    const res = await call(store({ overrides, custom, customBlocks: [VIDEOS, GONE] }));
    const body = RulesResponse.parse(res.body);
    expect(body.domains).toEqual(["vimeo.com", "youtube.com"]);
  });

  it("A built-in category block no longer covers a site moved into a custom category", async () => {
    const res = await call(store({ overrides, custom, rules: [{ kind: "category", value: "entertainment" }] }));
    const body = RulesResponse.parse(res.body);
    expect(body.domains).not.toContain("youtube.com");
    expect(body.domains).toContain("netflix.com");
  });

  it("A family without custom categories gets the old response shape", async () => {
    const res = await call(store({ overrides: [{ familyId: null, domain: "kidgame.com", category: "games" }] }));
    expect(res.body).not.toHaveProperty("customCategories");
    expect(res.body).not.toHaveProperty("customOverrides");
    expect(res.body).not.toHaveProperty("customLimits");
  });

  it("At most 30 categories are sent", async () => {
    const many = Array.from({ length: MAX_CUSTOM_CATEGORIES + 5 }, (_, i) => ({
      id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
      name: `C${i}`,
    }));
    const res = await call(store({ custom: many }));
    expect(RulesResponse.parse(res.body).customCategories).toHaveLength(MAX_CUSTOM_CATEGORIES);
  });

  it("A failed custom read fails closed", async () => {
    for (const throwIn of ["listCustomCategories", "listCustomLimits", "listCustomBlocks"] as const) {
      const res = await call(store({ overrides, custom, throwIn }));
      expect(res.status, throwIn).toBe(500);
      expect(res.body).toEqual({ error: "server_error" });
    }
  });

  it("Other devices' custom seconds go in otherCustomUsage", async () => {
    const other = { day: "2026-12-01", seconds: { games: 60 }, custom: { [VIDEOS]: 300 } };
    const res = await call(store({ custom, other }));
    expect(res.body).toMatchObject({
      otherUsage: { day: "2026-12-01", seconds: { games: 60 } },
      otherCustomUsage: { day: "2026-12-01", seconds: { [VIDEOS]: 300 } },
    });
    expect((res.body as { otherUsage: object }).otherUsage).not.toHaveProperty("custom");
  });
});
