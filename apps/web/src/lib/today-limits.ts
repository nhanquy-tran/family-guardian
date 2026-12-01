import { categoryKeyOf, CATEGORIES, isBuiltInCategory, localDay, type CategoryKey, type CustomCategory } from "@fg/shared";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { DailyLimit } from "./daily-limits";
import { mergeOverrideRows, OVERRIDE_COLUMNS, type OverrideRow } from "./family-categories";

export type LimitRow = { category: CategoryKey; minutesPerDay: number; usedSeconds: number; reached: boolean };
export type ChildLimits = {
  childId: string;
  name: string;
  allowedHours: { start: string; end: string } | null;
  rows: LimitRow[];
};
export type TodayLimitsResult = { status: "ok"; children: ChildLimits[]; custom?: CustomCategory[] } | { status: "error" };

const PAGE = 1000;

type Page = { data: unknown; error: unknown };

async function readPages(fetchPage: (from: number, to: number) => PromiseLike<Page>): Promise<unknown[] | null> {
  const all: unknown[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await fetchPage(from, from + PAGE - 1);
    if (error || !Array.isArray(data)) return null;
    all.push(...data);
    if (data.length < PAGE) return all;
  }
}

export function summarizeLimits(
  limits: DailyLimit[],
  usage: { domain: string; seconds: number }[],
  overrides: Readonly<Record<string, CategoryKey>>,
): LimitRow[] {
  const used = new Map<CategoryKey, number>();
  for (const u of usage) {
    const category = categoryKeyOf(u.domain, overrides);
    used.set(category, (used.get(category) ?? 0) + u.seconds);
  }
  const custom = limits.filter((l) => !isBuiltInCategory(l.category)).map((l) => l.category);
  return [...CATEGORIES, ...custom].flatMap((category) => {
    const limit = limits.find((l) => l.category === category);
    if (!limit) return [];
    const usedSeconds = used.get(category) ?? 0;
    return [{ category, minutesPerDay: limit.minutesPerDay, usedSeconds, reached: usedSeconds >= limit.minutesPerDay * 60 }];
  });
}

type ChildRow = { id: string; name: string; allowed_start: string | null; allowed_end: string | null };
type LimitDbRow = { child_id: string; category: CategoryKey; minutes_per_day: number };

async function load(client: SupabaseClient, fallbackTz: string, now: Date): Promise<TodayLimitsResult> {
  const family = await client.from("families").select("timezone").maybeSingle();
  if (family.error) return { status: "error" };
  const familyTz = (family.data as { timezone?: unknown } | null)?.timezone;
  // Limits reset on the family's day, the one the extension enforces.
  const tz = typeof familyTz === "string" && familyTz !== "" ? familyTz : fallbackTz;
  const today = localDay(now.toISOString(), tz);

  const children = (await readPages((f, t) =>
    client.from("children").select("id, name, allowed_start, allowed_end").order("name").range(f, t),
  )) as ChildRow[] | null;
  const limits = (await readPages((f, t) =>
    client.from("child_category_limits").select("child_id, category, minutes_per_day").order("child_id").range(f, t),
  )) as LimitDbRow[] | null;
  const customLimits = (await readPages((f, t) =>
    client.from("child_custom_category_limits").select("child_id, category_id, minutes_per_day").order("child_id").range(f, t),
  )) as { child_id: string; category_id: string; minutes_per_day: number }[] | null;
  const cats = (await readPages((f, t) =>
    client.from("domain_categories").select(OVERRIDE_COLUMNS).order("domain").range(f, t),
  )) as OverrideRow[] | null;
  const custom = (await readPages((f, t) => client.from("family_categories").select("id, name").order("name").range(f, t))) as
    | CustomCategory[]
    | null;
  if (!children || !limits || !customLimits || !cats || !custom) return { status: "error" };

  const overrides = mergeOverrideRows(cats);
  const allLimits: LimitDbRow[] = [
    ...limits,
    ...customLimits.map((l) => ({ child_id: l.child_id, category: l.category_id, minutes_per_day: l.minutes_per_day })),
  ];

  const result: ChildLimits[] = [];
  for (const child of children) {
    const own = allLimits
      .filter((l) => l.child_id === child.id)
      .map((l) => ({ category: l.category, minutesPerDay: l.minutes_per_day }));
    const allowedHours =
      typeof child.allowed_start === "string" && typeof child.allowed_end === "string"
        ? { start: child.allowed_start, end: child.allowed_end }
        : null;
    let rows: LimitRow[] = [];
    if (own.length > 0) {
      const usage = (await readPages((f, t) =>
        client.rpc("usage_by_day", { child_id: child.id, tz, days: 1 }).order("day").order("domain").range(f, t),
      )) as { day: unknown; domain: unknown; seconds: unknown }[] | null;
      if (!usage) return { status: "error" };
      rows = summarizeLimits(
        own,
        usage.filter((u) => String(u.day) === today).map((u) => ({ domain: String(u.domain), seconds: Number(u.seconds) })),
        overrides,
      );
    }
    result.push({ childId: child.id, name: child.name, allowedHours, rows });
  }
  return { status: "ok", children: result, ...(custom.length > 0 ? { custom } : {}) };
}

/** Today's use of each child's daily limits; any failed read returns an error and no partial data. */
export async function loadTodayLimits(client: SupabaseClient, fallbackTz: string, now: Date): Promise<TodayLimitsResult> {
  try {
    return await load(client, fallbackTz, now);
  } catch {
    return { status: "error" };
  }
}
