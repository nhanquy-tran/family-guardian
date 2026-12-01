import {
  categoryKeyOf,
  CATEGORIES,
  dayRangeUtc,
  localDay,
  type CategoryKey,
  type CategoryTotals,
  type CustomCategory,
} from "@fg/shared";
import type { SupabaseClient } from "@supabase/supabase-js";
import { mergeOverrideRows, OVERRIDE_COLUMNS, type OverrideRow } from "./family-categories";
import { ONLINE_THRESHOLD_MS } from "./devices/status";

export const WINDOW_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60_000;
const PAGE = 1000;

export type TimelineDayRow = { day: string; minuteOfDay: number; domains: string[]; seconds: number[] };
export type RecentInput = {
  tz: string;
  now: Date;
  overrides: Readonly<Record<string, CategoryKey>>;
  devices: { browser: string; lastSeenAt: string | null }[];
  timeline: TimelineDayRow[];
  blocks: { domain: string; at: string }[];
};
export type RecentSummary = {
  lastConnection: { at: string; browser: string } | null;
  activeNow: boolean;
  lastBrowsing: string | null;
  activeSeconds: number;
  topSites: { domain: string; seconds: number; category: CategoryKey }[];
  byCategory: CategoryTotals;
  blocked: { domain: string; count: number }[];
};
export type ChildRecent = RecentSummary & { childId: string; name: string };
export type RecentResult = { status: "ok"; children: ChildRecent[]; custom?: CustomCategory[] } | { status: "error" };

export function summarizeRecent(input: RecentInput): RecentSummary {
  const end = input.now.getTime();
  const start = end - WINDOW_MS;
  const totals = new Map<string, number>();
  const byCategory = Object.fromEntries(CATEGORIES.map((c) => [c, 0])) as CategoryTotals;
  let lastBrowsingMs: number | null = null;

  for (const row of input.timeline) {
    const at = Date.parse(dayRangeUtc(row.day, input.tz).startUtc) + row.minuteOfDay * MINUTE_MS;
    if (at < start || at > end) continue;
    row.domains.forEach((domain, i) => {
      const seconds = row.seconds[i] ?? 0;
      totals.set(domain, (totals.get(domain) ?? 0) + seconds);
      const key = categoryKeyOf(domain, input.overrides);
      byCategory[key] = (byCategory[key] ?? 0) + seconds;
    });
    if (lastBrowsingMs === null || at > lastBrowsingMs) lastBrowsingMs = at;
  }

  const seen = input.devices
    .filter((d): d is { browser: string; lastSeenAt: string } => d.lastSeenAt !== null)
    .sort((a, b) => Date.parse(b.lastSeenAt) - Date.parse(a.lastSeenAt))[0];

  const blockCounts = new Map<string, number>();
  for (const b of input.blocks) {
    const at = Date.parse(b.at);
    if (at >= start && at <= end) blockCounts.set(b.domain, (blockCounts.get(b.domain) ?? 0) + 1);
  }

  return {
    lastConnection: seen ? { at: seen.lastSeenAt, browser: seen.browser } : null,
    activeNow: seen ? end - Date.parse(seen.lastSeenAt) < ONLINE_THRESHOLD_MS : false,
    lastBrowsing: lastBrowsingMs === null ? null : new Date(lastBrowsingMs).toISOString(),
    activeSeconds: [...totals.values()].reduce((s, v) => s + v, 0),
    topSites: [...totals.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 5)
      .map(([domain, seconds]) => ({ domain, seconds, category: categoryKeyOf(domain, input.overrides) })),
    byCategory,
    blocked: [...blockCounts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([domain, count]) => ({ domain, count })),
  };
}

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

/** Loads everything the "Last 24 hours" cards need with the parent's session client; any failed read returns an error. */
export async function loadRecentActivity(client: SupabaseClient, tz: string, now: Date): Promise<RecentResult> {
  const startIso = new Date(now.getTime() - WINDOW_MS).toISOString();
  // A day with a DST change can put three local days in the window, so the middle is checked too.
  const middle = new Date(now.getTime() - WINDOW_MS / 2).toISOString();
  const days = [...new Set([localDay(startIso, tz), localDay(middle, tz), localDay(now.toISOString(), tz)])];

  const children = (await readPages((f, t) => client.from("children").select("id, name").order("name").range(f, t))) as
    | { id: string; name: string }[]
    | null;
  const devices = (await readPages((f, t) =>
    client.from("devices").select("id, child_id, browser, last_seen_at").order("id").range(f, t),
  )) as { id: string; child_id: string; browser: string; last_seen_at: string | null }[] | null;
  const cats = (await readPages((f, t) =>
    client.from("domain_categories").select(OVERRIDE_COLUMNS).order("domain").range(f, t),
  )) as OverrideRow[] | null;
  const custom = (await readPages((f, t) => client.from("family_categories").select("id, name").order("name").range(f, t))) as
    | CustomCategory[]
    | null;
  if (!children || !devices || !cats || !custom) return { status: "error" };

  const overrides = mergeOverrideRows(cats);

  const result: ChildRecent[] = [];
  for (const child of children) {
    const own = devices.filter((d) => d.child_id === child.id);
    const timeline: TimelineDayRow[] = [];
    for (const day of days) {
      const rows = await readPages((f, t) =>
        client.rpc("usage_timeline", { child_id: child.id, tz, day }).order("minute_of_day").range(f, t),
      );
      if (!rows) return { status: "error" };
      for (const r of rows as { minute_of_day: number; domains: unknown; seconds: unknown }[]) {
        timeline.push({
          day,
          minuteOfDay: Number(r.minute_of_day),
          domains: Array.isArray(r.domains) ? (r.domains as string[]) : [],
          seconds: Array.isArray(r.seconds) ? (r.seconds as number[]) : [],
        });
      }
    }
    let blocks: { domain: string; at: string }[] = [];
    if (own.length > 0) {
      const rows = await readPages((f, t) =>
        client
          .from("block_events")
          .select("domain, at")
          .in("device_id", own.map((d) => d.id))
          .gt("at", startIso)
          .order("at")
          .range(f, t),
      );
      if (!rows) return { status: "error" };
      blocks = rows as { domain: string; at: string }[];
    }
    const summary = summarizeRecent({
      tz,
      now,
      overrides,
      devices: own.map((d) => ({ browser: d.browser, lastSeenAt: d.last_seen_at })),
      timeline,
      blocks,
    });
    result.push({ childId: child.id, name: child.name, ...summary });
  }
  return { status: "ok", children: result, ...(custom.length > 0 ? { custom } : {}) };
}

/** One line for the overview heading: who is online now, or null when the family has no children. */
export function onlineSummary(children: { name: string; activeNow: boolean }[]): string | null {
  if (children.length === 0) return null;
  const online = children.filter((c) => c.activeNow).map((c) => c.name);
  if (online.length === 0) return "No one is online right now.";
  if (online.length === 1) return `${online[0]} is online now.`;
  return `${online.slice(0, -1).join(", ")} and ${online.at(-1)} are online now.`;
}
