import { CATEGORIES, SEED_CATEGORIES, type Category } from "@fg/shared";

/** Category values stay lowercase; parents read them capitalised. */
export const categoryLabel = (c: Category): string => c.charAt(0).toUpperCase() + c.slice(1);

/** The first 4 built-in sites per category, in the seed list order (best known first); family changes show on the Categories page. */
export const CATEGORY_EXAMPLES = Object.fromEntries(
  CATEGORIES.map((c) => [c, Object.keys(SEED_CATEGORIES).filter((d) => SEED_CATEGORIES[d] === c).slice(0, 4)]),
) as Record<Category, string[]>;
