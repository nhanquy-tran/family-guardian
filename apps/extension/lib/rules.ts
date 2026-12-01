import { MAX_RULE_DOMAINS, mergeCategoryOverrides, RulesResponse, type CategoryKey } from "@fg/shared";
import { ALLOWED_HOURS_RULE_ID, reconcileHours } from "./hours";
import { buildLimitRules, evaluateLimitBlocks, parseOtherCustomUsage, parseOtherUsage, type CategoryLimit } from "./limits";
import type { Get, KeyValueStore } from "./storage";

export interface Rule {
  id: number;
  priority: number;
  action: { type: "redirect"; redirect: { extensionPath: string } };
  condition: { requestDomains?: string[]; excludedRequestDomains?: string[]; regexFilter?: string; resourceTypes: ["main_frame"] };
}

export interface Dnr {
  getDynamicRules(): Promise<{ id: number }[]>;
  updateDynamicRules(options: { removeRuleIds: number[]; addRules: Rule[] }): Promise<void>;
}

export interface SyncDeps {
  baseUrl: string;
  token: string;
  store: KeyValueStore;
  get: Get;
  dnr: Dnr;
  now?: number;
  alarms?: { create(name: string, info: { when: number }): unknown };
}

export type SyncResult = { kind: "ok"; rulesVersion: number } | { kind: "failed" };

const DOMAIN_PATTERN = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;

export function buildRules(domains: string[]): Rule[] {
  const valid = new Set<string>();
  for (const domain of domains) {
    if (valid.size >= MAX_RULE_DOMAINS) break;
    if (domain.length <= 253 && DOMAIN_PATTERN.test(domain)) valid.add(domain);
  }
  return [...valid].map((domain, i) => ({
    id: i + 1,
    priority: 1,
    action: { type: "redirect", redirect: { extensionPath: `/blocked.html?d=${domain}` } },
    condition: { requestDomains: [domain], resourceTypes: ["main_frame"] },
  }));
}

export async function applyRules(
  dnr: Dnr,
  domains: string[],
  limitBlocked: Record<string, CategoryKey> = {},
): Promise<void> {
  const existing = await dnr.getDynamicRules();
  const manual = buildRules(domains);
  await dnr.updateDynamicRules({
    removeRuleIds: existing.map((r) => r.id).filter((id) => id !== ALLOWED_HOURS_RULE_ID),
    addRules: [...manual, ...buildLimitRules(limitBlocked, manual.length + 1)],
  });
}

export async function syncRules(deps: SyncDeps): Promise<SyncResult> {
  try {
    const response = await deps.get(`${deps.baseUrl}/api/device/rules`, {
      headers: { Authorization: `Bearer ${deps.token}` },
    });
    if (response.status !== 200) return { kind: "failed" };
    const raw: unknown = await response.json();
    const parsed = RulesResponse.safeParse(raw);
    if (!parsed.success) return { kind: "failed" };
    const { domains, timezone, allowedHours } = parsed.data;
    // Custom categories (ADR 0026) join the built-in ones under their id; one map and one list from here on.
    const limits: CategoryLimit[] = [
      ...parsed.data.limits,
      ...(parsed.data.customLimits ?? []).map((l) => ({ category: l.id, minutesPerDay: l.minutesPerDay })),
    ];
    const categoryOverrides = mergeCategoryOverrides(parsed.data.categoryOverrides, parsed.data.customOverrides ?? {});
    const customNames = Object.fromEntries((parsed.data.customCategories ?? []).map((c) => [c.id, c.name]));
    const now = deps.now ?? Date.now();
    const fresh = parseOtherUsage(raw);
    const freshCustom = fresh === undefined ? undefined : (parseOtherCustomUsage(raw) ?? { day: fresh.day, seconds: {} });
    if (fresh !== undefined) await deps.store.set("otherUsage", fresh);
    if (freshCustom !== undefined) await deps.store.set("otherCustomUsage", freshCustom);
    const limitBlocked = evaluateLimitBlocks({
      limits,
      usage: await deps.store.get("limitUsage"),
      otherUsage: fresh ?? (await deps.store.get("otherUsage")),
      otherCustomUsage: freshCustom ?? (await deps.store.get("otherCustomUsage")),
      overrides: categoryOverrides,
      manualDomains: domains,
      now,
      timezone,
    });
    await applyRules(deps.dnr, domains, limitBlocked);
    await deps.store.set("rulesLimits", limits);
    if (timezone === undefined) await deps.store.remove(["rulesTimezone"]);
    else await deps.store.set("rulesTimezone", timezone);
    await deps.store.set("rulesOverrides", categoryOverrides);
    await deps.store.set("rulesCustomNames", customNames);
    await deps.store.set("limitBlocked", limitBlocked);
    await deps.store.set("rulesDomains", parsed.data.domains);
    if (allowedHours === null) await deps.store.remove(["rulesAllowedHours"]);
    else await deps.store.set("rulesAllowedHours", allowedHours);
    await deps.store.set("rulesVersion", parsed.data.rulesVersion);
    await reconcileHours({ store: deps.store, dnr: deps.dnr, alarms: deps.alarms, now });
    return { kind: "ok", rulesVersion: parsed.data.rulesVersion };
  } catch {
    return { kind: "failed" };
  }
}
