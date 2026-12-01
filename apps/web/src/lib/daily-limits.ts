import { CATEGORIES, isBuiltInCategory, isCustomCategoryId, type CategoryKey } from "@fg/shared";
import type { SupabaseClient } from "@supabase/supabase-js";

export type DailyLimit = { category: CategoryKey; minutesPerDay: number };
export type DailyLimitError = "invalid_category" | "invalid_minutes" | "not_found" | "failed";
export type SaveLimitsResult = { ok: true } | { ok: false; error: DailyLimitError };
export type ListLimitsResult = { ok: true; limits: DailyLimit[] } | { ok: false; error: "failed" };

const TABLE = "child_category_limits";
const CUSTOM_TABLE = "child_custom_category_limits";

/** Built-in limits in category order, then the child's custom category limits (key: category id). */
export async function listDailyLimits(client: SupabaseClient, childId: string): Promise<ListLimitsResult> {
  try {
    const { data, error } = await client.from(TABLE).select("category, minutes_per_day").eq("child_id", childId);
    if (error || !data) return { ok: false, error: "failed" };
    const rows = data as { category: string; minutes_per_day: number }[];
    const limits: DailyLimit[] = CATEGORIES.flatMap((category) => {
      const row = rows.find((r) => r.category === category);
      return row ? [{ category, minutesPerDay: row.minutes_per_day }] : [];
    });
    const custom = await client.from(CUSTOM_TABLE).select("category_id, minutes_per_day").eq("child_id", childId);
    if (custom.error || !custom.data) return { ok: false, error: "failed" };
    for (const row of custom.data as { category_id?: unknown; minutes_per_day: number }[]) {
      if (isCustomCategoryId(row.category_id)) limits.push({ category: row.category_id, minutesPerDay: row.minutes_per_day });
    }
    return { ok: true, limits };
  } catch {
    return { ok: false, error: "failed" };
  }
}

/** Values keyed by category (built-in name or custom id); an empty value clears that limit. */
export async function saveDailyLimits(
  client: SupabaseClient,
  childId: string,
  values: Record<string, string>,
): Promise<SaveLimitsResult> {
  const set: { child_id: string; category: string; minutes_per_day: number }[] = [];
  const cleared: string[] = [];
  const customSet: { child_id: string; category_id: string; minutes_per_day: number }[] = [];
  const customCleared: string[] = [];
  for (const [category, raw] of Object.entries(values)) {
    const builtIn = isBuiltInCategory(category);
    if (!builtIn && !isCustomCategoryId(category)) return { ok: false, error: "invalid_category" };
    const text = raw.trim();
    if (text === "") {
      (builtIn ? cleared : customCleared).push(category);
      continue;
    }
    const minutes = /^\d+$/.test(text) ? Number(text) : NaN;
    if (!(minutes >= 5 && minutes <= 1440)) return { ok: false, error: "invalid_minutes" };
    if (builtIn) set.push({ child_id: childId, category, minutes_per_day: minutes });
    else customSet.push({ child_id: childId, category_id: category, minutes_per_day: minutes });
  }
  try {
    // A delete matching no limit is normal, so a clear-only save checks that RLS lets the parent see the child.
    if (set.length === 0 && customSet.length === 0) {
      const { data, error } = await client.from("children").select("id").eq("id", childId);
      if (error || !data) return { ok: false, error: "failed" };
      if (data.length === 0) return { ok: false, error: "not_found" };
    }
    if (set.length > 0) {
      const { error } = await client.from(TABLE).upsert(set, { onConflict: "child_id,category" });
      if (error) return { ok: false, error: "failed" };
    }
    if (customSet.length > 0) {
      const { error } = await client.from(CUSTOM_TABLE).upsert(customSet, { onConflict: "child_id,category_id" });
      if (error) return { ok: false, error: "failed" };
    }
    if (cleared.length > 0) {
      const { error } = await client.from(TABLE).delete().eq("child_id", childId).in("category", cleared);
      if (error) return { ok: false, error: "failed" };
    }
    if (customCleared.length > 0) {
      const { error } = await client.from(CUSTOM_TABLE).delete().eq("child_id", childId).in("category_id", customCleared);
      if (error) return { ok: false, error: "failed" };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "failed" };
  }
}
