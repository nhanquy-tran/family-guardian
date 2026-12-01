import { isBuiltInCategory, isCustomCategoryId, type CategoryKey } from "@fg/shared";
import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizeBlockDomain } from "./block-rules";

/** `category` is a built-in name, or the id of the family's custom category (ADR 0026). */
export type CategoryOverride = { id: string; domain: string; category: CategoryKey };
export type CategoryOverrideError = "invalid_domain" | "invalid_category" | "not_found" | "failed";
export type CategoryOverrideResult = { ok: true } | { ok: false; error: CategoryOverrideError };
export type ListOverridesResult = { ok: true; overrides: CategoryOverride[] } | { ok: false; error: "failed" };

export async function listCategoryOverrides(client: SupabaseClient): Promise<ListOverridesResult> {
  const { data, error } = await client
    .from("domain_categories")
    .select("id, domain, category, custom_category_id")
    .not("family_id", "is", null);
  if (error || !data) return { ok: false, error: "failed" };
  const overrides = (data as (CategoryOverride & { custom_category_id?: string | null })[])
    .map(({ id, domain, category, custom_category_id }) => ({ id, domain, category: custom_category_id || category }))
    .sort((a, b) => (a.domain < b.domain ? -1 : a.domain > b.domain ? 1 : 0));
  return { ok: true, overrides };
}

export async function saveCategoryOverride(
  client: SupabaseClient,
  domainInput: string,
  category: string,
): Promise<CategoryOverrideResult> {
  const domain = normalizeBlockDomain(domainInput);
  if (!domain) return { ok: false, error: "invalid_domain" };
  const custom = isCustomCategoryId(category);
  if (!custom && !isBuiltInCategory(category)) return { ok: false, error: "invalid_category" };

  const { data: parent, error: parentError } = await client.from("parents").select("family_id").maybeSingle();
  const familyId = (parent as { family_id?: string } | null)?.family_id;
  if (parentError || !familyId) return { ok: false, error: "failed" };

  if (custom) {
    // `category` stays a valid built-in value for old readers; the foreign key keeps the id inside the family.
    const { error } = await client
      .from("domain_categories")
      .upsert({ family_id: familyId, domain, category: "other", custom_category_id: category }, { onConflict: "family_id,domain" });
    if (!error) return { ok: true };
    return { ok: false, error: error.code === "23503" ? "invalid_category" : "failed" };
  }

  // A site leaving a custom category needs its custom id cleared, which an upsert of the old columns would keep.
  const { data: current, error: readError } = await client
    .from("domain_categories")
    .select("custom_category_id")
    .eq("family_id", familyId)
    .eq("domain", domain);
  if (readError) return { ok: false, error: "failed" };
  const wasCustom = Array.isArray(current) && current.some((r: { custom_category_id?: unknown }) => Boolean(r.custom_category_id));
  const { error } = wasCustom
    ? await client
        .from("domain_categories")
        .update({ category, custom_category_id: null })
        .eq("family_id", familyId)
        .eq("domain", domain)
    : await client.from("domain_categories").upsert({ family_id: familyId, domain, category }, { onConflict: "family_id,domain" });
  return error ? { ok: false, error: "failed" } : { ok: true };
}

export async function removeCategoryOverride(client: SupabaseClient, id: string): Promise<CategoryOverrideResult> {
  const { data, error } = await client.from("domain_categories").delete().eq("id", id).select("id");
  if (error || !data) return { ok: false, error: "failed" };
  return data.length > 0 ? { ok: true } : { ok: false, error: "not_found" };
}
