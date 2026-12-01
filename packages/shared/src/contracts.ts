import { z } from "zod";
import { CATEGORIES } from "./categories";
import { CATEGORY_NAME_MAX, CUSTOM_CATEGORY_ID, MAX_CUSTOM_CATEGORIES } from "./custom-categories";
import { BROWSER_NAMES } from "./extension";

export const MAX_HEARTBEAT_ENTRIES = 1440;
export const MAX_BLOCKED_ATTEMPTS = 1000;
export const MAX_RULE_DOMAINS = 5000;

export const UsageEntry = z.object({
  minuteUtc: z.iso.datetime(),
  domain: z.string().min(1).max(253),
  seconds: z.number().int().min(1).max(60),
});

export const BlockedAttempt = z.object({
  at: z.iso.datetime(),
  domain: z.string().min(1).max(253),
});

export const HeartbeatRequest = z.object({
  entries: z.array(UsageEntry).max(MAX_HEARTBEAT_ENTRIES),
  currentDomain: z.string().max(253).nullable(),
  browser: z.enum(BROWSER_NAMES),
  extensionVersion: z.string().max(32),
  blocked: z.array(BlockedAttempt).max(MAX_BLOCKED_ATTEMPTS).optional(),
  siteAccess: z.boolean().optional(),
});

export const HeartbeatEnvelope = z.object({
  entries: z.array(z.unknown()),
  currentDomain: z.string().max(253).nullable(),
  browser: z.enum(BROWSER_NAMES),
  extensionVersion: z.string().max(32),
  blocked: z.array(z.unknown()).optional(),
  siteAccess: z.boolean().optional(),
});

export const HeartbeatResponse = z.object({
  rulesVersion: z.number().int().nonnegative(),
});

export const HHMM_PATTERN = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

export type AllowedHours = { start: string; end: string };

export function parseAllowedHours(start: unknown, end: unknown): AllowedHours | null {
  if (typeof start !== "string" || typeof end !== "string") return null;
  if (!HHMM_PATTERN.test(start) || !HHMM_PATTERN.test(end) || start === end) return null;
  return { start, end };
}

const CustomCategoryId = z.string().regex(CUSTOM_CATEGORY_ID);

/** UTF-16 length can be up to twice the 40 characters the database allows. */
export const CustomCategorySchema = z.object({ id: CustomCategoryId, name: z.string().min(1).max(CATEGORY_NAME_MAX * 2) });

export const RulesResponse = z.object({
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
  // Custom categories (ADR 0026): new optional fields; older extensions strip them.
  customCategories: z.array(CustomCategorySchema).max(MAX_CUSTOM_CATEGORIES).optional(),
  customOverrides: z
    .record(z.string().max(253), CustomCategoryId)
    .refine((m) => Object.keys(m).length <= MAX_RULE_DOMAINS)
    .optional(),
  customLimits: z
    .array(z.object({ id: CustomCategoryId, minutesPerDay: z.number().int().min(5).max(1440) }))
    .max(MAX_CUSTOM_CATEGORIES)
    .refine((l) => new Set(l.map((x) => x.id)).size === l.length)
    .optional(),
});

export const OtherUsage = z.object({
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  seconds: z.partialRecord(z.enum(CATEGORIES), z.number().int().min(0)),
});
export type OtherUsage = z.infer<typeof OtherUsage>;

/** The other devices' seconds per custom category, sent next to `otherUsage` (which never carries custom keys). */
export const OtherCustomUsage = z.object({
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  seconds: z.record(CustomCategoryId, z.number().int().min(0)),
});
export type OtherCustomUsage = z.infer<typeof OtherCustomUsage>;

export type RulesResponse = z.infer<typeof RulesResponse>;
export type BlockedAttempt = z.infer<typeof BlockedAttempt>;
export type UsageEntry = z.infer<typeof UsageEntry>;
export type HeartbeatRequest = z.infer<typeof HeartbeatRequest>;
export type HeartbeatResponse = z.infer<typeof HeartbeatResponse>;
