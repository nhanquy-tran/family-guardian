import type { Category, CustomCategory } from "@fg/shared";
import type { SupabaseClient } from "@supabase/supabase-js";
import { mergeOverrideRows, OVERRIDE_COLUMNS, type OverrideRow } from "../family-categories";
import { browserLabel } from "../devices/status";
import type { DigestChild, DigestIncident, DigestSource } from "./content";
import type { DigestStore } from "./send";
import type { WeeklyTotals } from "./weekly-report";
import type { ReportStore } from "./weekly-report-send";

function fail(what: string): never {
  throw new Error(`${what} failed`);
}

type FamilyRow = { id: string; digest_frequency: "daily" | "weekly"; digest_hour: number; timezone: string; created_at: string };

export function createDigestStore(client: SupabaseClient): DigestStore {
  return {
    async listFamilies() {
      const { data, error } = await client.from("families").select("id, digest_frequency, digest_hour, timezone, created_at");
      if (error || !data) fail("list families");
      return (data as FamilyRow[]).map((f) => ({
        id: f.id,
        frequency: f.digest_frequency,
        hour: f.digest_hour,
        timezone: f.timezone,
        createdAt: f.created_at,
      }));
    },

    async claimDigest(familyId, frequency, periodStart) {
      const { data, error } = await client
        .from("digest_runs")
        .upsert(
          { family_id: familyId, frequency, period_start: periodStart },
          { onConflict: "family_id,frequency,period_start", ignoreDuplicates: true },
        )
        .select("family_id");
      if (error) fail("digest claim");
      return (data ?? []).length > 0;
    },

    async releaseDigest(familyId, frequency, periodStart) {
      const { error } = await client
        .from("digest_runs")
        .delete()
        .eq("family_id", familyId)
        .eq("frequency", frequency)
        .eq("period_start", periodStart);
      if (error) fail("digest release");
    },

    async listParentEmails(familyId) {
      const { data, error } = await client.from("parents").select("user_id").eq("family_id", familyId);
      if (error || !data) fail("list parents");
      const emails: string[] = [];
      for (const row of data as { user_id: string }[]) {
        const { data: found, error: userError } = await client.auth.admin.getUserById(row.user_id);
        if (userError) fail("get parent");
        const email = found.user?.email;
        if (email) emails.push(email);
      }
      return emails;
    },
  };
}

export function createReportStore(client: SupabaseClient): ReportStore {
  const { claimDigest, releaseDigest, listParentEmails } = createDigestStore(client);
  return {
    claimDigest,
    releaseDigest,
    listParentEmails,
    async listReportFamilies() {
      const { data, error } = await client
        .from("families")
        .select("id, digest_frequency, digest_hour, timezone, created_at")
        .eq("weekly_report_enabled", true);
      if (error || !data) fail("list report families");
      return (data as FamilyRow[]).map((f) => ({
        id: f.id,
        frequency: f.digest_frequency,
        hour: f.digest_hour,
        timezone: f.timezone,
        createdAt: f.created_at,
      }));
    },
  };
}

export function createWeeklyTotals(client: SupabaseClient): WeeklyTotals {
  return async (childIds, start, end) => {
    const { data, error } = await client.rpc("usage_total_seconds", { p_child_ids: childIds, p_start: start, p_end: end });
    if (error || !data) fail("usage totals");
    return Object.fromEntries((data as { child_id: string; seconds: number | string }[]).map((r) => [r.child_id, Number(r.seconds)]));
  };
}

const PAGE = 1000;

type ChildRow = { id: string; name: string; homework_categories: Category[] | null; homework_domains: string[] | null };
type DeviceRow = { id: string; child_id: string; browser: string; os: string };
type AlertRow = { device_id: string; incident_last_seen_at: string; resolved_at: string | null };
type UsageRow = { minute_utc: string; domain: string; seconds: number };

export function createDigestSource(client: SupabaseClient): DigestSource {
  const deviceIdCache = new Map<string, string[]>();
  async function deviceIds(childId: string): Promise<string[]> {
    const cached = deviceIdCache.get(childId);
    if (cached) return cached;
    const { data, error } = await client.from("devices").select("id").eq("child_id", childId);
    if (error || !data) fail("list devices");
    const ids = (data as { id: string }[]).map((d) => d.id);
    deviceIdCache.set(childId, ids);
    return ids;
  }

  return {
    async listChildren(familyId) {
      const { data, error } = await client
        .from("children")
        .select("id, name, homework_categories, homework_domains")
        .eq("family_id", familyId)
        .order("created_at");
      if (error || !data) fail("list children");
      return (data as ChildRow[]).map(
        (c): DigestChild => ({
          id: c.id,
          name: c.name,
          homeworkCategories: c.homework_categories ?? [],
          homeworkDomains: c.homework_domains ?? [],
        }),
      );
    },

    async listIncidents(childIds, start, end) {
      if (childIds.length === 0) return [];
      const { data: devices, error } = await client.from("devices").select("id, child_id, browser, os").in("child_id", childIds);
      if (error || !devices) fail("list devices");
      const byId = new Map((devices as DeviceRow[]).map((d) => [d.id, d]));
      if (byId.size === 0) return [];

      const { data: alerts, error: alertError } = await client
        .from("alerts")
        .select("device_id, incident_last_seen_at, resolved_at")
        .eq("kind", "offline")
        .in("device_id", [...byId.keys()])
        .gte("incident_last_seen_at", start)
        .lt("incident_last_seen_at", end)
        .order("incident_last_seen_at");
      if (alertError || !alerts) fail("list alerts");

      const incidents: DigestIncident[] = [];
      for (const a of alerts as AlertRow[]) {
        const device = byId.get(a.device_id);
        if (!device) continue;
        incidents.push({
          childId: device.child_id,
          browser: browserLabel(device.browser),
          os: device.os,
          startedAt: a.incident_last_seen_at,
          resolvedAt: a.resolved_at,
        });
      }
      return incidents;
    },

    async listSiteAccessIncidents(childIds, start, end) {
      if (childIds.length === 0) return [];
      const { data: devices, error } = await client.from("devices").select("id, child_id, browser, os").in("child_id", childIds);
      if (error || !devices) fail("list devices");
      const byId = new Map((devices as DeviceRow[]).map((d) => [d.id, d]));
      if (byId.size === 0) return [];

      const { data: rows, error: rowError } = await client
        .from("site_access_incidents")
        .select("device_id, started_at, resolved_at")
        .in("device_id", [...byId.keys()])
        .gte("started_at", start)
        .lt("started_at", end)
        .order("started_at");
      if (rowError || !rows) fail("list site access incidents");

      const incidents: DigestIncident[] = [];
      for (const r of rows as { device_id: string; started_at: string; resolved_at: string | null }[]) {
        const device = byId.get(r.device_id);
        if (!device) continue;
        incidents.push({
          childId: device.child_id,
          browser: browserLabel(device.browser),
          os: device.os,
          startedAt: r.started_at,
          resolvedAt: r.resolved_at,
        });
      }
      return incidents;
    },

    // Service role: every read names the family explicitly.
    async listCategories(familyId) {
      const rows: OverrideRow[] = [];
      for (let from = 0; ; from += PAGE) {
        const { data, error } = await client
          .from("domain_categories")
          .select(OVERRIDE_COLUMNS)
          .or(`family_id.is.null,family_id.eq.${familyId}`)
          .order("domain")
          .order("family_id", { nullsFirst: true })
          .range(from, from + PAGE - 1);
        if (error || !data) fail("list categories");
        rows.push(...(data as OverrideRow[]));
        if (data.length < PAGE) break;
      }
      const { data: custom, error } = await client.from("family_categories").select("id, name").eq("family_id", familyId);
      if (error || !custom) fail("list family categories");
      return { overrides: mergeOverrideRows(rows), custom: (custom as CustomCategory[]).map(({ id, name }) => ({ id, name })) };
    },

    async listDevices(childIds) {
      if (childIds.length === 0) return [];
      const { data, error } = await client.from("devices").select("child_id, browser, last_seen_at").in("child_id", childIds);
      if (error || !data) fail("list devices");
      return (data as { child_id: string; browser: string; last_seen_at: string | null }[]).map((d) => ({
        childId: d.child_id,
        browser: browserLabel(d.browser),
        lastSeenAt: d.last_seen_at,
      }));
    },

    async listBlocks(childIds, start, end) {
      if (childIds.length === 0) return [];
      const { data: devices, error } = await client.from("devices").select("id, child_id").in("child_id", childIds);
      if (error || !devices) fail("list devices");
      const owner = new Map((devices as { id: string; child_id: string }[]).map((d) => [d.id, d.child_id]));
      if (owner.size === 0) return [];
      const blocks: { childId: string; domain: string }[] = [];
      for (let from = 0; ; from += PAGE) {
        const { data, error: blockError } = await client
          .from("block_events")
          .select("device_id, domain, at")
          .in("device_id", [...owner.keys()])
          .gte("at", start)
          .lt("at", end)
          .order("at")
          .range(from, from + PAGE - 1);
        if (blockError || !data) fail("list blocks");
        for (const b of data as { device_id: string; domain: string }[]) {
          const childId = owner.get(b.device_id);
          if (childId) blocks.push({ childId, domain: b.domain });
        }
        if (data.length < PAGE) return blocks;
      }
    },

    async readUsage(childId, start, end, from, to) {
      const ids = await deviceIds(childId);
      if (ids.length === 0) return [];
      const { data, error } = await client
        .from("usage_minutes")
        .select("minute_utc, domain, seconds")
        .in("device_id", ids)
        .gte("minute_utc", start)
        .lt("minute_utc", end)
        .order("minute_utc")
        .order("domain")
        .order("device_id")
        .range(from, to);
      if (error || !data) fail("read usage");
      return (data as UsageRow[]).map((r) => ({ minuteUtc: r.minute_utc, domain: r.domain, seconds: r.seconds }));
    },
  };
}
