"use server";

import { isBuiltInCategory, isCategoryKey } from "@fg/shared";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { normalizeBlockDomain } from "../../../lib/block-rules";
import { removeCategoryOverride, saveCategoryOverride } from "../../../lib/category-overrides";
import {
  createFamilyCategory,
  deleteFamilyCategory,
  renameFamilyCategory,
  type FamilyCategoryResult,
} from "../../../lib/family-categories";
import { createClient } from "../../../lib/supabase/server";

const PATH = "/dashboard/categories";
const field = (formData: FormData, key: string) => String(formData.get(key) ?? "");

/** Back to the checked site with a confirmation; `from` and `reset` only shape the message, after validation. */
function done(params: Record<string, string>): never {
  revalidatePath(PATH);
  const query = new URLSearchParams(params).toString();
  redirect(query ? `${PATH}?${query}` : PATH);
}

export async function saveAction(formData: FormData): Promise<void> {
  const category = field(formData, "category");
  const result = await saveCategoryOverride(await createClient(), field(formData, "domain"), category);
  if (!result.ok) redirect(`${PATH}?error=${result.error}`);
  const domain = normalizeBlockDomain(field(formData, "domain")) ?? "";
  const from = field(formData, "from");
  done({ domain, ...(isCategoryKey(from) ? { from } : {}), to: category });
}

export async function removeAction(formData: FormData): Promise<void> {
  const result = await removeCategoryOverride(await createClient(), field(formData, "id"));
  if (!result.ok) redirect(`${PATH}?error=${result.error}`);
  const domain = normalizeBlockDomain(field(formData, "domain"));
  const builtIn = field(formData, "builtIn");
  done(domain && isBuiltInCategory(builtIn) ? { domain, reset: builtIn } : {});
}

function finishCategory(result: FamilyCategoryResult): never {
  if (!result.ok) redirect(`${PATH}?error=${result.error}`);
  done({});
}

export async function createCategoryAction(formData: FormData): Promise<void> {
  finishCategory(await createFamilyCategory(await createClient(), field(formData, "name")));
}

export async function renameCategoryAction(formData: FormData): Promise<void> {
  finishCategory(await renameFamilyCategory(await createClient(), field(formData, "id"), field(formData, "name")));
}

export async function deleteCategoryAction(formData: FormData): Promise<void> {
  finishCategory(await deleteFamilyCategory(await createClient(), field(formData, "id")));
}
