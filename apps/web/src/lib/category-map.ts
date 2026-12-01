import { categorize, isSchoolHost, SEED_CATEGORIES, type Category, type CategoryKey, type CustomCategory } from "@fg/shared";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CategoryOverride } from "./category-overrides";

export type MapSource = "built-in" | "family" | "unlisted";
export type MapRow = {
  domain: string;
  category: CategoryKey;
  builtIn: Category;
  source: MapSource;
  override: { id: string; domain: string } | null;
  visited: boolean;
};
export type MapInput = {
  globalOverrides: Readonly<Record<string, Category>>;
  familyOverrides: readonly CategoryOverride[];
  visited: readonly string[];
};
export type CategoryMapResult = { ok: true; rows: MapRow[]; input: MapInput; custom: CustomCategory[] } | { ok: false };

const PAGE = 1000;

/** Hosts the domain falls under, most specific first: m.youtube.com, youtube.com. */
const coveredBy = (domain: string, key: string) => domain === key || domain.endsWith(`.${key}`);

function mostSpecific<T extends { domain: string }>(domain: string, items: readonly T[]): T | undefined {
  return items.filter((i) => coveredBy(domain, i.domain)).sort((a, b) => b.domain.length - a.domain.length)[0];
}

export function describeDomain(rawDomain: string, input: MapInput, visited = false): MapRow {
  const domain = rawDomain.trim().toLowerCase();
  const builtIn = categorize(domain, input.globalOverrides);
  const family = mostSpecific(
    domain,
    input.familyOverrides.map((o) => ({ ...o, domain: o.domain.toLowerCase() })),
  );
  const listed =
    [...Object.keys(SEED_CATEGORIES), ...Object.keys(input.globalOverrides)].some((k) => coveredBy(domain, k)) || isSchoolHost(domain);
  return {
    domain,
    category: family ? family.category : builtIn,
    builtIn,
    source: family ? "family" : listed ? "built-in" : "unlisted",
    override: family ? { id: family.id, domain: family.domain } : null,
    visited,
  };
}

export function buildCategoryMap(input: MapInput): MapRow[] {
  const visited = new Set(input.visited.map((d) => d.toLowerCase()));
  const domains = new Set([
    ...Object.keys(SEED_CATEGORIES),
    ...Object.keys(input.globalOverrides),
    ...input.familyOverrides.map((o) => o.domain.toLowerCase()),
    ...visited,
  ]);
  return [...domains]
    .map((d) => describeDomain(d, input, visited.has(d)))
    .sort((a, b) => Number(b.visited) - Number(a.visited) || (a.domain < b.domain ? -1 : a.domain > b.domain ? 1 : 0));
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

/** Reads the family's categories and the sites its children visited in the last 7 days; null rows on any error. */
export async function loadCategoryMap(client: SupabaseClient, tz: string): Promise<CategoryMapResult> {
  const cats = await readPages((from, to) =>
    client.from("domain_categories").select("id, domain, category, family_id, custom_category_id").order("domain").range(from, to),
  );
  if (!cats) return { ok: false };
  const rows = cats as { id: string; domain: string; category: Category; family_id: string | null; custom_category_id?: string | null }[];
  const globalOverrides: Record<string, Category> = {};
  for (const r of rows) if (r.family_id === null) globalOverrides[r.domain.toLowerCase()] = r.category;
  const familyOverrides = rows
    .filter((r) => r.family_id !== null)
    .map(({ id, domain, category, custom_category_id }) => ({ id, domain, category: custom_category_id || category }));
  const custom = await readPages((from, to) => client.from("family_categories").select("id, name").order("name").range(from, to));
  if (!custom) return { ok: false };

  const { data: children, error } = await client.from("children").select("id");
  if (error || !Array.isArray(children)) return { ok: false };

  const visited = new Set<string>();
  for (const child of children as { id: string }[]) {
    const days = await readPages((from, to) =>
      client.rpc("usage_by_day", { child_id: child.id, tz, days: 7 }).order("day").order("domain").range(from, to),
    );
    if (!days) return { ok: false };
    for (const d of days as { domain: string }[]) visited.add(String(d.domain).toLowerCase());
  }
  const input: MapInput = { globalOverrides, familyOverrides, visited: [...visited] };
  return { ok: true, rows: buildCategoryMap(input), input, custom: custom as CustomCategory[] };
}
