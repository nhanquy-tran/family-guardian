import {
  categoryKeyOf,
  isCustomCategoryId,
  MAX_CUSTOM_CATEGORIES,
  MAX_RULE_DOMAINS,
  type Category,
  type CategoryKey,
} from "@fg/shared";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { HeartbeatStore } from "./heartbeat";
import type { OtherUsageWithCustom } from "./other-usage";
import type { RulesStore } from "./rules-endpoint";

const PAGE = 1000;

async function loadOtherUsage(client: SupabaseClient, deviceId: string): Promise<OtherUsageWithCustom | null> {
  const { data: rows, error } = await client.rpc("device_other_usage", { p_device_id: deviceId });
  if (error) throw error;
  const usage = (rows ?? []) as { day: string; domain: string | null; seconds: number | string }[];
  const first = usage[0];
  if (!first) return null;

  const { data: dev, error: devError } = await client
    .from("devices")
    .select("children(family_id)")
    .eq("id", deviceId)
    .maybeSingle();
  if (devError) throw devError;
  const familyId = (dev?.children as unknown as { family_id: string } | null)?.family_id;
  if (!familyId) return null;

  const overrideRows: { family_id: string | null; domain: string; category: Category; custom_category_id?: string | null }[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error: ovError } = await client
      .from("domain_categories")
      .select("family_id, domain, category, custom_category_id")
      .or(`family_id.is.null,family_id.eq.${familyId}`)
      .order("domain")
      .order("family_id", { nullsFirst: true })
      .range(from, from + PAGE - 1);
    if (ovError) throw ovError;
    overrideRows.push(...((data ?? []) as typeof overrideRows));
    if ((data ?? []).length < PAGE) break;
  }
  const overrides: Record<string, CategoryKey> = {};
  for (const row of overrideRows) if (row.family_id === null) overrides[row.domain] = row.category;
  for (const row of overrideRows) if (row.family_id !== null) overrides[row.domain] = row.custom_category_id || row.category;

  const seconds: Partial<Record<Category, number>> = {};
  const custom: Record<string, number> = {};
  for (const row of usage) {
    if (row.domain === null) continue;
    const key = categoryKeyOf(row.domain, overrides);
    if (isCustomCategoryId(key)) custom[key] = (custom[key] ?? 0) + Number(row.seconds);
    else seconds[key as Category] = (seconds[key as Category] ?? 0) + Number(row.seconds);
  }
  return Object.keys(custom).length > 0 ? { day: first.day, seconds, custom } : { day: first.day, seconds };
}

export function createHeartbeatStore(client: SupabaseClient): HeartbeatStore {
  return {
    async findDevice(tokenHash) {
      const { data, error } = await client
        .from("devices")
        .select("id, children(rules_version)")
        .eq("token_hash", tokenHash)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const child = data.children as unknown as { rules_version: number } | null;
      if (!child) return null;
      return { deviceId: data.id as string, rulesVersion: child.rules_version };
    },
    async upsertUsage(rows) {
      const { error } = await client.from("usage_minutes").upsert(rows, { onConflict: "device_id,minute_utc,domain" });
      if (error) throw error;
    },
    async insertBlocked(rows) {
      const { error } = await client
        .from("block_events")
        .upsert(rows, { onConflict: "device_id,at,domain", ignoreDuplicates: true });
      if (error) throw error;
    },
    async updateDevice(deviceId, patch) {
      const { error } = await client.from("devices").update(patch).eq("id", deviceId);
      if (error) throw error;
    },
    otherUsage: (deviceId) => loadOtherUsage(client, deviceId),
  };
}

export function createRulesStore(client: SupabaseClient): RulesStore {
  return {
    async findChild(tokenHash) {
      const { data, error } = await client
        .from("devices")
        .select("id, child_id, children(family_id, rules_version, allowed_start, allowed_end, families(timezone))")
        .eq("token_hash", tokenHash)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const child = data.children as unknown as {
        family_id: string;
        rules_version: number;
        allowed_start: string | null;
        allowed_end: string | null;
        families: { timezone: string } | null;
      } | null;
      if (!child) return null;
      return {
        deviceId: data.id as string,
        childId: data.child_id as string,
        familyId: child.family_id,
        rulesVersion: child.rules_version,
        timezone: child.families?.timezone || "UTC",
        allowedHours:
          child.allowed_start !== null && child.allowed_end !== null
            ? { start: child.allowed_start, end: child.allowed_end }
            : null,
      };
    },
    async listRules(childId) {
      const { data, error } = await client
        .from("block_rules")
        .select("kind, value")
        .eq("child_id", childId)
        .limit(MAX_RULE_DOMAINS);
      if (error) throw error;
      return (data ?? []) as { kind: "domain" | "category"; value: string }[];
    },
    async listLimits(childId) {
      const { data, error } = await client
        .from("child_category_limits")
        .select("category, minutes_per_day")
        .eq("child_id", childId);
      if (error) throw error;
      return (data ?? []).map((row) => ({
        category: row.category as Category,
        minutesPerDay: row.minutes_per_day as number,
      }));
    },
    async listCategoryOverrides(familyId) {
      const { data, error } = await client
        .from("domain_categories")
        .select("family_id, domain, category, custom_category_id")
        .or(`family_id.is.null,family_id.eq.${familyId}`)
        .limit(MAX_RULE_DOMAINS);
      if (error) throw error;
      return (data ?? []).map((row) => ({
        familyId: row.family_id as string | null,
        domain: row.domain as string,
        category: row.category as Category,
        customCategoryId: (row.custom_category_id as string | null | undefined) ?? null,
      }));
    },
    async listCustomCategories(familyId) {
      const { data, error } = await client
        .from("family_categories")
        .select("id, name")
        .eq("family_id", familyId)
        .order("created_at")
        .order("id")
        .limit(MAX_CUSTOM_CATEGORIES);
      if (error) throw error;
      return (data ?? []).map((row) => ({ id: row.id as string, name: row.name as string }));
    },
    async listCustomLimits(childId) {
      const { data, error } = await client
        .from("child_custom_category_limits")
        .select("category_id, minutes_per_day")
        .eq("child_id", childId)
        .limit(MAX_CUSTOM_CATEGORIES);
      if (error) throw error;
      return (data ?? []).map((row) => ({ id: row.category_id as string, minutesPerDay: row.minutes_per_day as number }));
    },
    async listCustomBlocks(childId) {
      const { data, error } = await client
        .from("child_custom_category_blocks")
        .select("category_id")
        .eq("child_id", childId)
        .limit(MAX_CUSTOM_CATEGORIES);
      if (error) throw error;
      return (data ?? []).map((row) => row.category_id as string);
    },
    otherUsage: (deviceId) => loadOtherUsage(client, deviceId),
  };
}
