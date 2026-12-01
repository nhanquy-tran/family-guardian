import { CATEGORIES, isBuiltInCategory, SEED_CATEGORIES, type Category, type CategoryKey, type CustomCategory } from "@fg/shared";

/**
 * Category values stay lowercase; parents read them capitalised. A custom category reads as its name;
 * an id that is no longer listed (deleted meanwhile) reads as "Other", where its sites went back to.
 */
export const categoryLabel = (c: CategoryKey, custom: readonly CustomCategory[] = []): string => {
  if (isBuiltInCategory(c)) return c.charAt(0).toUpperCase() + c.slice(1);
  return custom.find((x) => x.id === c)?.name ?? "Other";
};

/** The first 4 built-in sites per category, in the seed list order (best known first); family changes show on the Categories page. */
export const CATEGORY_EXAMPLES = Object.fromEntries(
  CATEGORIES.map((c) => [c, Object.keys(SEED_CATEGORIES).filter((d) => SEED_CATEGORIES[d] === c).slice(0, 4)]),
) as Record<Category, string[]>;
