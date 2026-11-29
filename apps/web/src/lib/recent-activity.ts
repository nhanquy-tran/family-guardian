import { categorize, CATEGORIES, dayRangeUtc, localDay, type Category } from "@fg/shared";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ONLINE_THRESHOLD_MS } from "./devices/status";

export const WINDOW_MS = 12 * 60 * 60 * 1000;
const MINUTE_MS = 60_000;
const PAGE = 1000;

export type TimelineDayRow = { day: string; minuteOfDay: number; domains: string[]; seconds: number[] };
export type RecentInput = {
  tz: string;
  now: Date;
  overrides: Readonly<Record<string, Category>>;
  devices: { browser: string; lastSeenAt: string | null }[];
  timeline: TimelineDayRow[];
  blocks: { domain: string; at: string }[];
};
export type RecentSummary = {
  lastConnection: { at: string; browser: string } | null;
  activeNow: boolean;
  lastBrowsing: string | null;
  activeSeconds: number;
  topSites: { domain: string; seconds: number; category: Category }[];
  byCategory: Record<Category, number>;
  blocked: { domain: string; count: number }[];
};
export type ChildRecent = RecentSummary & { childId: string; name: string };
export type RecentResult = { status: "ok"; children: ChildRecent[] } | { status: "error" };

export function summarizeRecent(input: RecentInput): RecentSummary {
  const end = input.now.getTime();
  const start = end - WINDOW_MS;
  const totals = new Map<string, number>();
  const byCategory = Object.fromEntries(CATEGORIES.map((c) => [c, 0])) as Record<Category, number>;
  let lastBrowsingMs: number | null = null;

  for (const row of input.timeline) {
    const at = Date.parse(dayRangeUtc(row.day, input.tz).startUtc) + row.minuteOfDay * MINUTE_MS;
    if (at < start || at > end) continue;
    row.domains.forEach((domain, i) => {
      const seconds = row.seconds[i] ?? 0;
      totals.set(domain, (totals.get(domain) ?? 0) + seconds);
      byCategory[categorize(domain, input.overrides)] += seconds;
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
      .map(([domain, seconds]) => ({ domain, seconds, category: categorize(domain, input.overrides) })),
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

async function loadTimeline(client: SupabaseClient, childId: string, tz: string, days: string[]): Promise<TimelineDayRow[] | null> {
  const timeline: TimelineDayRow[] = [];
  for (const day of days) {
    const rows = await readPages((f, t) =>
      client.rpc("usage_timeline", { child_id: childId, tz, day }).order("minute_of_day").range(f, t),
    );
    if (!rows) return null;
    for (const r of rows as { minute_of_day: number; domains: unknown; seconds: unknown }[]) {
      timeline.push({
        day,
        minuteOfDay: Number(r.minute_of_day),
        domains: Array.isArray(r.domains) ? (r.domains as string[]) : [],
        seconds: Array.isArray(r.seconds) ? (r.seconds as number[]) : [],
      });
    }
  }
  return timeline;
}

async function loadBlocks(
  client: SupabaseClient,
  deviceIds: string[],
  startIso: string,
): Promise<{ domain: string; at: string }[] | null> {
  if (deviceIds.length === 0) return [];
  const rows = await readPages((f, t) =>
    client
      .from("block_events")
      .select("domain, at")
      .in("device_id", deviceIds)
      .gt("at", startIso)
      .order("at")
      .range(f, t),
  );
  return rows as { domain: string; at: string }[] | null;
}

function mergeOverrides(cats: { domain: string; category: Category; family_id: string | null }[]): Record<string, Category> {
  const overrides: Record<string, Category> = {};
  for (const r of cats) if (r.family_id === null) overrides[r.domain.toLowerCase()] = r.category;
  for (const r of cats) if (r.family_id !== null) overrides[r.domain.toLowerCase()] = r.category;
  return overrides;
}

/** Everything the "Last 12 hours" cards need, read with the parent's session client; any failed read is an error. */
export async function loadRecentActivity(client: SupabaseClient, tz: string, now: Date): Promise<RecentResult> {
  const startIso = new Date(now.getTime() - WINDOW_MS).toISOString();
  const days = [...new Set([localDay(now.toISOString(), tz), localDay(startIso, tz)])];

  const children = (await readPages((f, t) => client.from("children").select("id, name").order("name").range(f, t))) as
    | { id: string; name: string }[]
    | null;
  const devices = (await readPages((f, t) =>
    client.from("devices").select("id, child_id, browser, last_seen_at").order("id").range(f, t),
  )) as { id: string; child_id: string; browser: string; last_seen_at: string | null }[] | null;
  const cats = (await readPages((f, t) =>
    client.from("domain_categories").select("domain, category, family_id").order("domain").range(f, t),
  )) as { domain: string; category: Category; family_id: string | null }[] | null;
  if (!children || !devices || !cats) return { status: "error" };

  const overrides = mergeOverrides(cats);

  const result: ChildRecent[] = [];
  for (const child of children) {
    const own = devices.filter((d) => d.child_id === child.id);
    const timeline = await loadTimeline(client, child.id, tz, days);
    if (!timeline) return { status: "error" };
    const blocks = await loadBlocks(client, own.map((d) => d.id), startIso);
    if (!blocks) return { status: "error" };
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
  return { status: "ok", children: result };
}
