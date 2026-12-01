import { isBuiltInCategory, isCategoryKey, resolveTimezone, type Category, type CategoryKey } from "@fg/shared";
import { CategoryMapView } from "../../../components/category-map-view";
import { normalizeBlockDomain } from "../../../lib/block-rules";
import { describeDomain, loadCategoryMap } from "../../../lib/category-map";
import { createClient } from "../../../lib/supabase/server";
import { createCategoryAction, deleteCategoryAction, removeAction, renameCategoryAction, saveAction } from "./actions";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
const asKey = (value: string | undefined): CategoryKey | null => (value && isCategoryKey(value) ? value : null);
const asCategory = (value: string | undefined): Category | null => (value && isBuiltInCategory(value) ? value : null);

export default async function Page({ searchParams }: Props) {
  const query = await searchParams;
  const tz = resolveTimezone(first(query.tz) ?? null);
  const map = await loadCategoryMap(await createClient(), tz);
  const rawDomain = first(query.domain);
  const domain = rawDomain ? normalizeBlockDomain(rawDomain) : null;
  const visited = map.ok ? map.rows.some((r) => r.domain === domain && r.visited) : false;
  const checked = map.ok && domain ? describeDomain(domain, map.input, visited) : null;
  const to = asKey(first(query.to));
  const resetTo = asCategory(first(query.reset));
  return (
    <CategoryMapView
      rows={map.ok ? map.rows : null}
      checked={checked}
      error={first(query.error) ?? (rawDomain && !domain ? "invalid_domain" : null)}
      changed={domain && to ? { domain, from: asKey(first(query.from)), to } : null}
      reset={domain && resetTo ? { domain, category: resetTo } : null}
      customCategories={map.ok ? map.custom : []}
      actions={{ saveAction, removeAction }}
      categoryActions={{ createCategoryAction, renameCategoryAction, deleteCategoryAction }}
    />
  );
}
