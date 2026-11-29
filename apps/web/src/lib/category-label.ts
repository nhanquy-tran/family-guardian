import type { Category } from "@fg/shared";

/** Category values stay lowercase; parents read them capitalised. */
export const categoryLabel = (c: Category): string => c.charAt(0).toUpperCase() + c.slice(1);
