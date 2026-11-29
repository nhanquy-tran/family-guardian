import { categorize, MAX_RULE_DOMAINS, type Category, type OtherUsage } from "@fg/shared";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { HeartbeatStore } from "./heartbeat";
import type { RulesStore } from "./rules-endpoint";

const PAGE = 1000;

type UsageRow = { day: string; domain: string | null; seconds: number | string };
type OverrideRow = { family_id: string | null; domain: string; category: Category };

async function loadFamilyId(client: SupabaseClient, deviceId: string): Promise<string | undefined> {
  const { data: dev, error } = await client
    .from("devices")
    .select("children(family_id)")
    .eq("id", deviceId)
    .maybeSingle();
  if (error) throw error;
  return (dev?.children as unknown as { family_id: string } | null)?.family_id;
}

async function loadOverrideRows(client: SupabaseClient, familyId: string): Promise<OverrideRow[]> {
  const overrideRows: OverrideRow[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await client
      .from("domain_categories")
      .select("family_id, domain, category")
      .or(`family_id.is.null,family_id.eq.${familyId}`)
      .order("domain")
      .order("family_id", { nullsFirst: true })
      .range(from, from + PAGE - 1);
    if (error) throw error;
    overrideRows.push(...((data ?? []) as OverrideRow[]));
    if ((data ?? []).length < PAGE) return overrideRows;
  }
}

function mergeOverrides(rows: OverrideRow[]): Record<string, Category> {
  const overrides: Record<string, Category> = {};
  for (const row of rows) if (row.family_id === null) overrides[row.domain] = row.category;
  for (const row of rows) if (row.family_id !== null) overrides[row.domain] = row.category;
  return overrides;
}

function secondsByCategory(usage: UsageRow[], overrides: Record<string, Category>): Partial<Record<Category, number>> {
  const seconds: Partial<Record<Category, number>> = {};
  for (const row of usage) {
    if (row.domain === null) continue;
    const category = categorize(row.domain, overrides);
    seconds[category] = (seconds[category] ?? 0) + Number(row.seconds);
  }
  return seconds;
}

async function loadOtherUsage(client: SupabaseClient, deviceId: string): Promise<OtherUsage | null> {
  const { data: rows, error } = await client.rpc("device_other_usage", { p_device_id: deviceId });
  if (error) throw error;
  const usage = (rows ?? []) as UsageRow[];
  const first = usage[0];
  if (!first) return null;

  const familyId = await loadFamilyId(client, deviceId);
  if (!familyId) return null;

  const overrides = mergeOverrides(await loadOverrideRows(client, familyId));
  return { day: first.day, seconds: secondsByCategory(usage, overrides) };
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
        .select("family_id, domain, category")
        .or(`family_id.is.null,family_id.eq.${familyId}`)
        .limit(MAX_RULE_DOMAINS);
      if (error) throw error;
      return (data ?? []).map((row) => ({
        familyId: row.family_id as string | null,
        domain: row.domain as string,
        category: row.category as Category,
      }));
    },
    otherUsage: (deviceId) => loadOtherUsage(client, deviceId),
  };
}
