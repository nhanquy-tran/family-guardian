import {
  CATEGORIES,
  isBuiltInCategory,
  isCustomCategoryId,
  normalizeCategoryName,
  type Category,
  type CategoryKey,
  type CustomCategory,
} from "@fg/shared";
import type { SupabaseClient } from "@supabase/supabase-js";

export type { CustomCategory };
export type FamilyCategoryError = "invalid_name" | "duplicate" | "too_many" | "not_found" | "failed";
export type FamilyCategoryResult = { ok: true } | { ok: false; error: FamilyCategoryError };
export type ListFamilyCategoriesResult = { ok: true; categories: CustomCategory[] } | { ok: false; error: "failed" };

/** Columns every reader of `domain_categories` selects so custom rows resolve to their category. */
export const OVERRIDE_COLUMNS = "domain, category, family_id, custom_category_id";
export type OverrideRow = { domain: string; category: Category; family_id: string | null; custom_category_id?: string | null };

const TABLE = "family_categories";

/** Global rows first, then the family's rows (built-in name or custom id); keys lowercase. */
export function mergeOverrideRows(rows: readonly OverrideRow[]): Record<string, CategoryKey> {
  const overrides: Record<string, CategoryKey> = {};
  for (const r of rows) if (r.family_id === null) overrides[r.domain.toLowerCase()] = r.category;
  for (const r of rows) if (r.family_id !== null) overrides[r.domain.toLowerCase()] = r.custom_category_id || r.category;
  return overrides;
}

const byName = (a: CustomCategory, b: CustomCategory) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" });

/** Built-in categories in list order, then the family's own by name. */
export function categoryKeys(custom: readonly CustomCategory[]): CategoryKey[] {
  return [...CATEGORIES, ...[...custom].sort(byName).map((c) => c.id)];
}

/** The family's categories sorted by name; reads through RLS, so only the parent's family. */
export async function listFamilyCategories(client: SupabaseClient): Promise<ListFamilyCategoriesResult> {
  try {
    // The database holds at most MAX_CUSTOM_CATEGORIES per family, far below a PostgREST page.
    const { data, error } = await client.from(TABLE).select("id, name").order("name");
    if (error || !Array.isArray(data)) return { ok: false, error: "failed" };
    const categories = (data as CustomCategory[]).map(({ id, name }) => ({ id, name })).sort(byName);
    return { ok: true, categories };
  } catch {
    return { ok: false, error: "failed" };
  }
}

function writeError(error: { code?: string } | null): FamilyCategoryResult {
  if (!error) return { ok: true };
  if (error.code === "23505") return { ok: false, error: "duplicate" };
  if (error.code === "23514") return { ok: false, error: "too_many" };
  return { ok: false, error: "failed" };
}

export async function createFamilyCategory(client: SupabaseClient, rawName: string): Promise<FamilyCategoryResult> {
  const name = normalizeCategoryName(rawName);
  if (!name || isBuiltInCategory(name.toLowerCase())) return { ok: false, error: name ? "duplicate" : "invalid_name" };
  try {
    const { data: parent, error: parentError } = await client.from("parents").select("family_id").maybeSingle();
    const familyId = (parent as { family_id?: string } | null)?.family_id;
    if (parentError || !familyId) return { ok: false, error: "failed" };
    const { error } = await client.from(TABLE).insert({ family_id: familyId, name });
    return writeError(error);
  } catch {
    return { ok: false, error: "failed" };
  }
}

export async function renameFamilyCategory(client: SupabaseClient, id: string, rawName: string): Promise<FamilyCategoryResult> {
  const name = normalizeCategoryName(rawName);
  if (!name) return { ok: false, error: "invalid_name" };
  if (isBuiltInCategory(name.toLowerCase())) return { ok: false, error: "duplicate" };
  if (!isCustomCategoryId(id)) return { ok: false, error: "not_found" };
  try {
    const { data, error } = await client.from(TABLE).update({ name }).eq("id", id).select("id");
    if (error) return writeError(error);
    return Array.isArray(data) && data.length > 0 ? { ok: true } : { ok: false, error: "not_found" };
  } catch {
    return { ok: false, error: "failed" };
  }
}

/**
 * One delete: the database cascades move the category's sites back to built-in and remove its limits and
 * blocks in the same statement (ADR 0026), so a failure leaves everything as it was.
 */
export async function deleteFamilyCategory(client: SupabaseClient, id: string): Promise<FamilyCategoryResult> {
  if (!isCustomCategoryId(id)) return { ok: false, error: "not_found" };
  try {
    const { data, error } = await client.from(TABLE).delete().eq("id", id).select("id");
    if (error || !Array.isArray(data)) return { ok: false, error: "failed" };
    return data.length > 0 ? { ok: true } : { ok: false, error: "not_found" };
  } catch {
    return { ok: false, error: "failed" };
  }
}
