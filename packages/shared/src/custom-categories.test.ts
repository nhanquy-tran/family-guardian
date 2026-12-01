import { describe, expect, it } from "vitest";
import { z } from "zod";
import { CATEGORIES } from "./categories";
import { categoryDomains } from "./category-domains";
import { HHMM_PATTERN, MAX_RULE_DOMAINS, OtherCustomUsage, OtherUsage, RulesResponse } from "./contracts";
import {
  categoryKeyOf,
  isCategoryKey,
  isCustomCategoryId,
  MAX_CUSTOM_CATEGORIES,
  mergeCategoryOverrides,
  normalizeCategoryName,
} from "./custom-categories";
import { buildTimeline, summarizeDay, summarizeWeek } from "./usage-summary";

const VIDEOS = "0b6e3c4e-1f0a-4c55-9d1a-2f3b4c5d6e7f";
const READING = "7d1c2b3a-4e5f-4a6b-8c7d-9e0f1a2b3c4d";

/** The rules schema as installed extensions up to 0.3.0 have it (copied from main before #239). */
const OldRulesResponse = z.object({
  rulesVersion: z.number().int().nonnegative(),
  domains: z.array(z.string()).max(MAX_RULE_DOMAINS),
  truncated: z.boolean(),
  limits: z
    .array(z.object({ category: z.enum(CATEGORIES), minutesPerDay: z.number().int().min(5).max(1440) }))
    .max(CATEGORIES.length)
    .refine((l) => new Set(l.map((x) => x.category)).size === l.length)
    .default([]),
  timezone: z.string().min(1).max(64).optional(),
  categoryOverrides: z
    .record(z.string().max(253), z.enum(CATEGORIES))
    .refine((m) => Object.keys(m).length <= MAX_RULE_DOMAINS)
    .default({}),
  allowedHours: z
    .object({ start: z.string().regex(HHMM_PATTERN), end: z.string().regex(HHMM_PATTERN) })
    .refine((h) => h.start !== h.end)
    .nullable()
    .default(null),
});
const OldOtherUsage = z.object({
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  seconds: z.partialRecord(z.enum(CATEGORIES), z.number().int().min(0)),
});

const newResponse = {
  rulesVersion: 9,
  domains: ["roblox.com", "vimeo.com"],
  truncated: false,
  limits: [{ category: "games", minutesPerDay: 60 }],
  timezone: "Asia/Ho_Chi_Minh",
  categoryOverrides: { "youtube.com": "entertainment" },
  allowedHours: null,
  customCategories: [
    { id: VIDEOS, name: "School videos" },
    { id: READING, name: "Reading" },
  ],
  customOverrides: { "youtube.com": VIDEOS, "vimeo.com": VIDEOS, "goodreads.com": READING },
  customLimits: [{ id: VIDEOS, minutesPerDay: 30 }],
  otherUsage: { day: "2026-12-01", seconds: { games: 120 } },
  otherCustomUsage: { day: "2026-12-01", seconds: { [VIDEOS]: 300 } },
};

describe("custom category keys", () => {
  it("Keys are built-in names or uuids", () => {
    expect(isCategoryKey("games")).toBe(true);
    expect(isCategoryKey(VIDEOS)).toBe(true);
    expect(isCustomCategoryId("games")).toBe(false);
    for (const bad of ["music", "", "0B6E3C4E-1F0A-4C55-9D1A-2F3B4C5D6E7F", `${VIDEOS}x`, 3, null]) {
      expect(isCategoryKey(bad), String(bad)).toBe(false);
    }
  });

  it("Names are trimmed and 1 to 40 characters", () => {
    expect(normalizeCategoryName("  School   videos ")).toBe("School videos");
    expect(normalizeCategoryName("   ")).toBeNull();
    expect(normalizeCategoryName("x".repeat(40))).toBe("x".repeat(40));
    expect(normalizeCategoryName("x".repeat(41))).toBeNull();
    expect(normalizeCategoryName("😀".repeat(40))).toBe("😀".repeat(40));
  });

  it("A custom override wins over the global category, and the most specific host wins", () => {
    const merged = mergeCategoryOverrides({ "youtube.com": "entertainment", "music.youtube.com": "entertainment" }, { "youtube.com": VIDEOS });
    expect(categoryKeyOf("youtube.com", merged)).toBe(VIDEOS);
    expect(categoryKeyOf("m.youtube.com", merged)).toBe(VIDEOS);
    expect(categoryKeyOf("music.youtube.com", merged)).toBe("entertainment");
    expect(categoryKeyOf("roblox.com", merged)).toBe("games");
    expect(categoryKeyOf("example.com", merged)).toBe("other");
  });

  it("Category domains include sites in a custom category", () => {
    const overrides = mergeCategoryOverrides({}, { "youtube.com": VIDEOS, "vimeo.com": VIDEOS });
    const result = categoryDomains({ categories: [VIDEOS], overrides, limit: 10 });
    expect(result).toEqual({ domains: ["vimeo.com", "youtube.com"], truncated: false });
    expect(categoryDomains({ categories: ["entertainment"], overrides, limit: 1000 }).domains).not.toContain("youtube.com");
  });

  it("Summaries count custom categories", () => {
    const overrides = { "youtube.com": VIDEOS };
    const day = summarizeDay(
      [
        { domain: "youtube.com", seconds: 300 },
        { domain: "roblox.com", seconds: 60 },
      ],
      overrides,
    );
    expect(day.byCategory[VIDEOS]).toBe(300);
    expect(day.byCategory.games).toBe(60);
    expect(day.byCategory.entertainment).toBe(0);
    const week = summarizeWeek([{ day: "2026-12-01", domain: "youtube.com", seconds: 120 }], "UTC", "2026-12-01", overrides);
    expect(week.days.at(-1)?.byCategory[VIDEOS]).toBe(120);
    const slots = buildTimeline([{ minuteOfDay: 600, domains: ["youtube.com", "roblox.com"], seconds: [50, 10] }], "UTC", "2026-12-01", overrides);
    expect(slots).toEqual([{ minuteOfDay: 600, category: VIDEOS }]);
  });
});

describe("rules contract custom fields", () => {
  it("An installed (old) extension still parses a new response and sees no custom value", () => {
    const parsed = OldRulesResponse.safeParse(newResponse);
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.limits).toEqual([{ category: "games", minutesPerDay: 60 }]);
    expect(parsed.data.categoryOverrides).toEqual({ "youtube.com": "entertainment" });
    expect(parsed.data).not.toHaveProperty("customCategories");
    expect(parsed.data).not.toHaveProperty("customOverrides");
    expect(OldOtherUsage.safeParse(newResponse.otherUsage).success).toBe(true);
  });

  it("The new schema reads the custom fields, which stay optional", () => {
    const parsed = RulesResponse.parse(newResponse);
    expect(parsed.customCategories).toHaveLength(2);
    expect(parsed.customOverrides?.["goodreads.com"]).toBe(READING);
    expect(parsed.customLimits).toEqual([{ id: VIDEOS, minutesPerDay: 30 }]);
    const bare = RulesResponse.parse({ rulesVersion: 1, domains: [], truncated: false });
    expect(bare).not.toHaveProperty("customCategories");
    expect(bare).not.toHaveProperty("customLimits");
    expect(OtherCustomUsage.parse(newResponse.otherCustomUsage).seconds[VIDEOS]).toBe(300);
  });

  it("Custom values never fit the old fields", () => {
    const base = { rulesVersion: 1, domains: [], truncated: false };
    expect(RulesResponse.safeParse({ ...base, limits: [{ category: VIDEOS, minutesPerDay: 30 }] }).success).toBe(false);
    expect(RulesResponse.safeParse({ ...base, categoryOverrides: { "youtube.com": VIDEOS } }).success).toBe(false);
    expect(OtherUsage.safeParse({ day: "2026-12-01", seconds: { [VIDEOS]: 1 } }).success).toBe(false);
  });

  it("Custom fields are bounded", () => {
    const base = { rulesVersion: 1, domains: [], truncated: false };
    const many = Array.from({ length: MAX_CUSTOM_CATEGORIES + 1 }, (_, i) => ({
      id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
      name: `C${i}`,
    }));
    expect(RulesResponse.safeParse({ ...base, customCategories: many }).success).toBe(false);
    expect(RulesResponse.safeParse({ ...base, customCategories: [{ id: VIDEOS, name: "" }] }).success).toBe(false);
    expect(RulesResponse.safeParse({ ...base, customCategories: [{ id: "games", name: "Games" }] }).success).toBe(false);
    expect(RulesResponse.safeParse({ ...base, customOverrides: { "a.com": "games" } }).success).toBe(false);
    const dup = [
      { id: VIDEOS, minutesPerDay: 30 },
      { id: VIDEOS, minutesPerDay: 40 },
    ];
    expect(RulesResponse.safeParse({ ...base, customLimits: dup }).success).toBe(false);
    expect(RulesResponse.safeParse({ ...base, customLimits: [{ id: VIDEOS, minutesPerDay: 4 }] }).success).toBe(false);
    expect(RulesResponse.safeParse({ ...base, customCategories: [{ id: VIDEOS, name: "😀".repeat(40) }] }).success).toBe(true);
  });
});
