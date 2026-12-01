import {
  categoryDomains,
  MAX_CUSTOM_CATEGORIES,
  MAX_RULE_DOMAINS,
  mergeCategoryOverrides,
  RulesResponse,
  type Category,
  type CustomCategory,
} from "@fg/shared";
import { otherUsageFields, type OtherUsageFields, type OtherUsageWithCustom } from "./other-usage";
import { hashDeviceToken } from "./token";

export interface RulesStore {
  findChild(tokenHash: string): Promise<{ deviceId: string; childId: string; familyId: string; rulesVersion: number; timezone: string; allowedHours: { start: string; end: string } | null } | null>;
  listLimits(childId: string): Promise<{ category: Category; minutesPerDay: number }[]>;
  listRules(childId: string): Promise<{ kind: "domain" | "category"; value: string }[]>;
  /** Global rows (familyId null) and the family's rows; the handler lets family rows win. */
  listCategoryOverrides(
    familyId: string,
  ): Promise<{ familyId: string | null; domain: string; category: Category; customCategoryId?: string | null }[]>;
  otherUsage(deviceId: string): Promise<OtherUsageWithCustom | null>;
  /** The family's custom categories, oldest first (ADR 0026); absent in stores that predate them. */
  listCustomCategories?(familyId: string): Promise<CustomCategory[]>;
  listCustomLimits?(childId: string): Promise<{ id: string; minutesPerDay: number }[]>;
  /** Ids of the custom categories blocked for the child. */
  listCustomBlocks?(childId: string): Promise<string[]>;
}

export type RulesInput = { authorization: string | null; store: RulesStore };

export type RulesResult = {
  status: 200 | 401 | 500;
  body: (RulesResponse & OtherUsageFields) | { error: string };
  headers: Record<string, string>;
};

const HEADERS = { "Cache-Control": "no-store" };
const fail = (status: 401 | 500, error: string): RulesResult => ({ status, body: { error }, headers: HEADERS });

export async function handleRules({ authorization, store }: RulesInput): Promise<RulesResult> {
  const match = /^bearer (\S+)$/i.exec(authorization ?? "");
  if (!match) return fail(401, "unauthorized");

  try {
    const child = await store.findChild(hashDeviceToken(match[1]));
    if (!child) return fail(401, "unauthorized");

    const rules = await store.listRules(child.childId);
    const rows = await store.listCategoryOverrides(child.familyId);
    const limits = await store.listLimits(child.childId);
    const customCategories = ((await store.listCustomCategories?.(child.familyId)) ?? []).slice(0, MAX_CUSTOM_CATEGORIES);
    const customIds = new Set(customCategories.map((c) => c.id));
    const customLimits = ((await store.listCustomLimits?.(child.childId)) ?? []).filter((l) => customIds.has(l.id));
    const customBlocks = ((await store.listCustomBlocks?.(child.childId)) ?? []).filter((id) => customIds.has(id));

    // Custom rows go only in customOverrides; a row whose category is not listed is ignored.
    const customOverrides: Record<string, string> = {};
    let customCount = 0;
    for (const row of rows) {
      const id = row.customCategoryId;
      if (row.familyId === null || !id || !customIds.has(id) || customCount >= MAX_RULE_DOMAINS) continue;
      customOverrides[row.domain] = id;
      customCount++;
    }
    const builtInRows = rows.filter((row) => !row.customCategoryId);
    const overrides: Record<string, Category> = {};
    for (const row of builtInRows) if (row.familyId === null) overrides[row.domain] = row.category;
    for (const row of builtInRows) if (row.familyId !== null) overrides[row.domain] = row.category;

    const capped: Record<string, Category> = {};
    const mergedKeys = [
      ...builtInRows.filter((r) => r.familyId !== null).map((r) => r.domain),
      ...builtInRows.filter((r) => r.familyId === null).map((r) => r.domain),
    ];
    let count = 0;
    for (const key of new Set(mergedKeys)) {
      if (count >= MAX_RULE_DOMAINS) break;
      const category = overrides[key];
      if (category !== undefined) {
        capped[key] = category;
        count++;
      }
    }

    const explicit = [...new Set(rules.filter((r) => r.kind === "domain").map((r) => r.value))].sort();
    const expanded = categoryDomains({
      categories: [...rules.filter((r) => r.kind === "category").map((r) => r.value), ...customBlocks],
      overrides: mergeCategoryOverrides(capped, customOverrides),
      exclude: explicit,
      limit: Math.max(0, MAX_RULE_DOMAINS - explicit.length),
    });
    const body = RulesResponse.parse({
      rulesVersion: child.rulesVersion,
      domains: [...explicit, ...expanded.domains].slice(0, MAX_RULE_DOMAINS),
      truncated: expanded.truncated || explicit.length > MAX_RULE_DOMAINS,
      limits,
      timezone: child.timezone,
      categoryOverrides: capped,
      allowedHours: child.allowedHours,
      ...(customCategories.length > 0 ? { customCategories, customOverrides, customLimits } : {}),
    });
    let other: OtherUsageFields = {};
    try {
      other = otherUsageFields(await store.otherUsage(child.deviceId));
    } catch {
      other = {};
    }
    return { status: 200, body: { ...body, ...other }, headers: HEADERS };
  } catch {
    return fail(500, "server_error");
  }
}
