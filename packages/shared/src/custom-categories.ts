import { CATEGORIES, categorize, type Category } from "./categories";

/** A built-in category name, or the uuid of a family's custom category. The two sets never overlap. */
export type CategoryKey = string;
export type CustomCategory = { id: string; name: string };

export const MAX_CUSTOM_CATEGORIES = 30;
export const CATEGORY_NAME_MAX = 40;
export const CUSTOM_CATEGORY_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function isBuiltInCategory(value: unknown): value is Category {
  return typeof value === "string" && (CATEGORIES as readonly string[]).includes(value);
}

export function isCustomCategoryId(value: unknown): value is string {
  return typeof value === "string" && CUSTOM_CATEGORY_ID.test(value);
}

export function isCategoryKey(value: unknown): value is CategoryKey {
  return isBuiltInCategory(value) || isCustomCategoryId(value);
}

/** Trims and collapses inner whitespace; null when empty or longer than 40 characters. */
export function normalizeCategoryName(raw: string): string | null {
  const name = raw.replace(/\s+/g, " ").trim();
  return name.length >= 1 && [...name].length <= CATEGORY_NAME_MAX ? name : null;
}

/**
 * `categorize` with overrides whose values may be custom category ids. `categorize` returns an override's
 * value as stored, so the most-specific-host rule and the seed fallback stay exactly as they are.
 */
export function categoryKeyOf(domain: string, overrides?: Readonly<Record<string, CategoryKey>>): CategoryKey {
  return categorize(domain, overrides as Readonly<Record<string, Category>> | undefined);
}

/** Built-in overrides with the family's custom overrides on top (a domain has one family row, so they rarely meet). */
export function mergeCategoryOverrides(
  builtIn: Readonly<Record<string, Category>>,
  custom: Readonly<Record<string, string>>,
): Record<string, CategoryKey> {
  return { ...builtIn, ...custom };
}
