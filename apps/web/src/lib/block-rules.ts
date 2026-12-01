import { isBuiltInCategory, isCustomCategoryId } from "@fg/shared";
import type { SupabaseClient } from "@supabase/supabase-js";

export type BlockRule = { id: string; kind: "domain" | "category"; value: string };
export type BlockRuleError = "invalid_domain" | "invalid_category" | "duplicate" | "not_found" | "failed";
export type BlockRuleResult = { ok: true } | { ok: false; error: BlockRuleError };
export type ListRulesResult = { ok: true; rules: BlockRule[] } | { ok: false; error: "failed" };

const DOMAIN = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;
const CUSTOM_PREFIX = "custom:";
const CUSTOM_TABLE = "child_custom_category_blocks";
const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;

export function normalizeBlockDomain(input: string): string | null {
  let host = input.trim().toLowerCase();
  if (host.includes("://")) {
    try {
      host = new URL(host).hostname;
    } catch {
      return null;
    }
  } else {
    host = host.split(/[/?#]/)[0];
  }
  host = host.replace(/:\d*$/, "").replace(/\.$/, "").replace(/^www\./, "");
  if (host.length > 253 || !DOMAIN.test(host) || IPV4.test(host)) return null;
  return host;
}

export async function listBlockRules(client: SupabaseClient, childId: string): Promise<ListRulesResult> {
  const { data, error } = await client.from("block_rules").select("id, kind, value").eq("child_id", childId);
  if (error || !data) return { ok: false, error: "failed" };
  // A blocked custom category reads as a category rule whose value is the category id (ADR 0026).
  const custom = await client.from(CUSTOM_TABLE).select("category_id").eq("child_id", childId);
  if (custom.error || !custom.data) return { ok: false, error: "failed" };
  const customRules: BlockRule[] = (custom.data as { category_id?: unknown }[])
    .map((r) => r.category_id)
    .filter(isCustomCategoryId)
    .map((id) => ({ id: `${CUSTOM_PREFIX}${id}`, kind: "category", value: id }));
  const rules = [...(data as BlockRule[]), ...customRules].sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === "category" ? -1 : 1;
    return a.value < b.value ? -1 : a.value > b.value ? 1 : 0;
  });
  return { ok: true, rules };
}

async function insertRule(client: SupabaseClient, childId: string, kind: "domain" | "category", value: string) {
  const { error } = await client.from("block_rules").insert({ child_id: childId, kind, value });
  if (!error) return { ok: true } as const;
  return { ok: false, error: error.code === "23505" ? "duplicate" : "failed" } as const;
}

export async function addDomainRule(client: SupabaseClient, childId: string, input: string): Promise<BlockRuleResult> {
  const value = normalizeBlockDomain(input);
  if (!value) return { ok: false, error: "invalid_domain" };
  return insertRule(client, childId, "domain", value);
}

export async function addCategoryRule(client: SupabaseClient, childId: string, category: string): Promise<BlockRuleResult> {
  if (isCustomCategoryId(category)) {
    const { error } = await client.from(CUSTOM_TABLE).insert({ child_id: childId, category_id: category });
    if (!error) return { ok: true };
    return { ok: false, error: error.code === "23505" ? "duplicate" : "failed" };
  }
  if (!isBuiltInCategory(category)) return { ok: false, error: "invalid_category" };
  return insertRule(client, childId, "category", category);
}

export async function removeBlockRule(client: SupabaseClient, ruleId: string, childId?: string): Promise<BlockRuleResult> {
  if (ruleId.startsWith(CUSTOM_PREFIX)) {
    const categoryId = ruleId.slice(CUSTOM_PREFIX.length);
    if (!childId || !isCustomCategoryId(categoryId)) return { ok: false, error: "not_found" };
    const { data, error } = await client.from(CUSTOM_TABLE).delete().eq("child_id", childId).eq("category_id", categoryId).select("category_id");
    if (error || !data) return { ok: false, error: "failed" };
    return data.length > 0 ? { ok: true } : { ok: false, error: "not_found" };
  }
  const { data, error } = await client.from("block_rules").delete().eq("id", ruleId).select("id");
  if (error || !data) return { ok: false, error: "failed" };
  return data.length > 0 ? { ok: true } : { ok: false, error: "not_found" };
}
