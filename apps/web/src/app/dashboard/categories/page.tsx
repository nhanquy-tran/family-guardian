import { CATEGORIES, resolveTimezone, type Category } from "@fg/shared";
import { CategoryMapView } from "../../../components/category-map-view";
import { normalizeBlockDomain } from "../../../lib/block-rules";
import { describeDomain, loadCategoryMap } from "../../../lib/category-map";
import { createClient } from "../../../lib/supabase/server";
import { removeAction, saveAction } from "./actions";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
const asCategory = (value: string | undefined): Category | null =>
  value && (CATEGORIES as readonly string[]).includes(value) ? (value as Category) : null;

export default async function Page({ searchParams }: Props) {
  const query = await searchParams;
  const tz = resolveTimezone(first(query.tz) ?? null);
  const map = await loadCategoryMap(await createClient(), tz);
  const rawDomain = first(query.domain);
  const domain = rawDomain ? normalizeBlockDomain(rawDomain) : null;
  const visited = map.ok ? map.rows.some((r) => r.domain === domain && r.visited) : false;
  const checked = map.ok && domain ? describeDomain(domain, map.input, visited) : null;
  const to = asCategory(first(query.to));
  const resetTo = asCategory(first(query.reset));
  return (
    <CategoryMapView
      rows={map.ok ? map.rows : null}
      checked={checked}
      error={first(query.error) ?? (rawDomain && !domain ? "invalid_domain" : null)}
      changed={domain && to ? { domain, from: asCategory(first(query.from)), to } : null}
      reset={domain && resetTo ? { domain, category: resetTo } : null}
      actions={{ saveAction, removeAction }}
    />
  );
}
