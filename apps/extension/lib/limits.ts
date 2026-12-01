import {
  categoryDomains,
  categoryKeyOf,
  isCategoryKey,
  MAX_RULE_DOMAINS,
  OtherCustomUsage as OtherCustomUsageSchema,
  OtherUsage as OtherUsageSchema,
  type CategoryKey,
  type OtherCustomUsage,
  SEED_CATEGORIES,
  type Category,
  type OtherUsage,
  type UsageEntry,
} from "@fg/shared";
import type { Rule } from "./rules";

/** Keys are built-in category names or custom category ids (ADR 0026). */
export interface LimitUsage {
  day: string;
  seconds: Partial<Record<CategoryKey, number>>;
  domains: Record<string, CategoryKey>;
}

export interface CategoryLimit {
  category: CategoryKey;
  minutesPerDay: number;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}


export function dayKey(ms: number, timezone?: string): string {
  const format = (timeZone: string) => new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date(ms));
  try {
    return format(timezone ?? "UTC");
  } catch {
    return format("UTC");
  }
}

export function readLimits(raw: unknown): CategoryLimit[] {
  if (!Array.isArray(raw)) return [];
  const limits: CategoryLimit[] = [];
  for (const item of raw) {
    if (isObject(item) && isCategoryKey(item["category"]) && typeof item["minutesPerDay"] === "number") {
      limits.push({ category: item["category"], minutesPerDay: item["minutesPerDay"] });
    }
  }
  return limits;
}

export function readOverrides(raw: unknown): Record<string, CategoryKey> {
  const result: Record<string, CategoryKey> = {};
  if (!isObject(raw)) return result;
  for (const [domain, category] of Object.entries(raw)) if (isCategoryKey(category)) result[domain] = category;
  return result;
}

/** Stored usage for today's day key; anything stored for another day (or malformed) counts as empty. */
export function readUsage(stored: unknown, day: string): LimitUsage {
  if (!isObject(stored) || stored["day"] !== day) return { day, seconds: {}, domains: {} };
  const seconds: Partial<Record<CategoryKey, number>> = {};
  if (isObject(stored["seconds"])) {
    for (const [category, value] of Object.entries(stored["seconds"])) {
      if (isCategoryKey(category) && typeof value === "number") seconds[category] = value;
    }
  }
  return { day, seconds, domains: readOverrides(stored["domains"]) };
}

export function parseOtherUsage(raw: unknown): OtherUsage | undefined {
  const parsed = OtherUsageSchema.safeParse(isObject(raw) ? raw["otherUsage"] : undefined);
  return parsed.success ? parsed.data : undefined;
}

export function parseOtherCustomUsage(raw: unknown): OtherCustomUsage | undefined {
  const parsed = OtherCustomUsageSchema.safeParse(isObject(raw) ? raw["otherCustomUsage"] : undefined);
  return parsed.success ? parsed.data : undefined;
}

/**
 * Local seconds plus the other devices' seconds (built-in and custom categories); a stored value of
 * another day counts as empty.
 */
export function withOtherUsage(
  local: Partial<Record<CategoryKey, number>>,
  stored: unknown,
  day: string,
  storedCustom?: unknown,
): Partial<Record<CategoryKey, number>> {
  const total = { ...local };
  for (const parsed of [OtherUsageSchema.safeParse(stored), OtherCustomUsageSchema.safeParse(storedCustom)]) {
    if (!parsed.success || parsed.data.day !== day) continue;
    for (const [category, value] of Object.entries(parsed.data.seconds)) {
      if (isCategoryKey(category) && typeof value === "number") total[category] = (total[category] ?? 0) + value;
    }
  }
  return total;
}

export function addUsage(
  stored: unknown,
  entries: UsageEntry[],
  now: number,
  timezone: string | undefined,
  overrides: Record<string, CategoryKey>,
): LimitUsage {
  const day = dayKey(now, timezone);
  const usage = readUsage(stored, day);
  for (const entry of entries) {
    if (dayKey(Date.parse(entry.minuteUtc), timezone) !== day) continue;
    const category = categoryKeyOf(entry.domain, overrides);
    usage.seconds[category] = (usage.seconds[category] ?? 0) + entry.seconds;
    usage.domains[entry.domain] = category;
  }
  return usage;
}

export function minutesLeft(
  limits: CategoryLimit[],
  seconds: Partial<Record<CategoryKey, number>>,
  category: CategoryKey | null,
): number | null {
  const limit = limits.find((l) => l.category === category);
  if (limit === undefined || category === null) return null;
  const left = limit.minutesPerDay * 60 - (seconds[category] ?? 0);
  return left > 0 && left <= 300 ? Math.ceil(left / 60) : null;
}

export function overLimitCategories(limits: CategoryLimit[], seconds: Partial<Record<CategoryKey, number>>): CategoryKey[] {
  return limits.filter((l) => (seconds[l.category] ?? 0) >= l.minutesPerDay * 60).map((l) => l.category);
}

export function limitBlockDomains(
  categories: CategoryKey[],
  overrides: Record<string, CategoryKey>,
  seenToday: Record<string, CategoryKey>,
  manualDomains: string[],
): Record<string, CategoryKey> {
  const manual = new Set(manualDomains);
  const { domains } = categoryDomains({
    categories,
    overrides,
    extraHosts: Object.keys(seenToday),
    exclude: manual,
    limit: Math.max(0, MAX_RULE_DOMAINS - manual.size),
  });
  const result: Record<string, CategoryKey> = {};
  for (const domain of domains) result[domain] = categoryKeyOf(domain, overrides);
  return result;
}

export function buildLimitRules(blocked: Record<string, CategoryKey>, firstId: number): Rule[] {
  const room = Math.max(0, MAX_RULE_DOMAINS - firstId + 1);
  return Object.keys(blocked)
    .sort()
    .slice(0, room)
    .map((domain, i) => {
      const excluded = seedHosts.filter((host) => host.endsWith(`.${domain}`) && !Object.hasOwn(blocked, host));
      return {
        id: firstId + i,
        priority: 1,
        action: { type: "redirect", redirect: { extensionPath: `/blocked.html?d=${domain}&c=${blocked[domain]}` } },
        condition: {
          requestDomains: [domain],
          ...(excluded.length > 0 ? { excludedRequestDomains: excluded } : {}),
          resourceTypes: ["main_frame"],
        },
      };
    });
}

/** Built-in hosts, sorted: a limit rule on a domain leaves out those under it that are not limit-blocked themselves. */
const seedHosts = Object.keys(SEED_CATEGORIES).sort();

export function evaluateLimitBlocks(input: {
  limits: unknown;
  usage: unknown;
  otherUsage?: unknown;
  otherCustomUsage?: unknown;
  overrides: unknown;
  manualDomains: string[];
  now: number;
  timezone: string | undefined;
}): Record<string, CategoryKey> {
  const day = dayKey(input.now, input.timezone);
  const usage = readUsage(input.usage, day);
  const seconds = withOtherUsage(usage.seconds, input.otherUsage, day, input.otherCustomUsage);
  const over = overLimitCategories(readLimits(input.limits), seconds);
  if (over.length === 0) return {};
  return limitBlockDomains(over, readOverrides(input.overrides), usage.domains, input.manualDomains);
}
