import { BlockedAttempt, CATEGORIES, isCustomCategoryId, MAX_BLOCKED_ATTEMPTS } from "@fg/shared";

const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export function parseBlockedQueue(raw: unknown): BlockedAttempt[] {
  if (!Array.isArray(raw)) return [];
  const result: BlockedAttempt[] = [];
  for (const item of raw) {
    const parsed = BlockedAttempt.safeParse(item);
    if (parsed.success) result.push(parsed.data);
  }
  return result;
}

export function pruneBlocked(queue: BlockedAttempt[], now: number): BlockedAttempt[] {
  const recent = queue.filter((a) => Date.parse(a.at) >= now - MAX_AGE_MS);
  return recent.slice(-MAX_BLOCKED_ATTEMPTS);
}

export function addBlocked(queue: BlockedAttempt[], attempt: BlockedAttempt, now: number): BlockedAttempt[] {
  return pruneBlocked([...queue, attempt], now);
}

function pausedUntil(search: string): string | null {
  const h = new URLSearchParams(search).get("h");
  return h !== null && /^[0-9]{2}:[0-9]{2}$/.test(h) ? h : null;
}

/** The limit's category name: a built-in name, a custom category's name from the stored rules, or null. */
function limitCategory(search: string, customNames: Readonly<Record<string, unknown>>): string | null {
  const category = new URLSearchParams(search).get("c");
  if (category === null) return null;
  if ((CATEGORIES as readonly string[]).includes(category)) return category;
  if (!isCustomCategoryId(category)) return null;
  const name = Object.hasOwn(customNames, category) ? customNames[category] : undefined;
  return typeof name === "string" && name !== "" ? name : "this category";
}

/** Reads `d`, `c` and `h` only; a custom category is named from the stored rules (`rulesCustomNames`). */
export function describeBlock(search: string, customNames: Readonly<Record<string, unknown>> = {}): string {
  const until = pausedUntil(search);
  if (until !== null) return `Browsing is paused until ${until}`;
  const category = limitCategory(search, customNames);
  if (category !== null) return `Daily limit for ${category} reached`;
  return "This site is blocked";
}

/** The heading with custom names read from storage; the names-free heading when storage fails. */
export async function describeBlockFromStorage(
  search: string,
  get: (key: string) => Promise<Record<string, unknown>>,
): Promise<string> {
  try {
    const names = (await get("rulesCustomNames"))["rulesCustomNames"];
    return describeBlock(search, typeof names === "object" && names !== null ? (names as Record<string, unknown>) : {});
  } catch {
    return describeBlock(search);
  }
}

export function describeBlockDetail(search: string): string {
  if (pausedUntil(search) !== null) return "Your parent set the hours when browsing is allowed.";
  const category = new URLSearchParams(search).get("c");
  if (category !== null && ((CATEGORIES as readonly string[]).includes(category) || isCustomCategoryId(category))) {
    return "The daily limit for this kind of site is reached. It opens again tomorrow.";
  }
  return "Your parent has blocked this site. Ask them if you need it for school.";
}

export function parseBlockedMessage(raw: unknown): { domain: string } | null {
  if (typeof raw !== "object" || raw === null) return null;
  const m = raw as { type?: unknown; domain?: unknown };
  if (m.type !== "blocked" || typeof m.domain !== "string") return null;
  return { domain: m.domain };
}
