import { ACTIVE_TIME_NOTE } from "../active-time";
import { categoryKeyOf, type CategoryKey, type CustomCategory, type UsageEntry } from "@fg/shared";
import { categoryLabel } from "../category-label";
import { categoryColor, usedCategoryKeys } from "../usage";

export type DigestDevice = { childId: string; browser: string; lastSeenAt: string | null };
export type DigestBlock = { childId: string; domain: string };

export type ActivityCard = {
  activeSeconds: number;
  lastConnection: { browser: string; at: string } | null;
  topSites: { domain: string; seconds: number; category: CategoryKey }[];
  byCategory: { category: CategoryKey; seconds: number }[];
  blocked: { domain: string; count: number }[];
};

const TOP_SITES = 5;

export function summarizeActivity(
  entries: UsageEntry[],
  overrides: Readonly<Record<string, CategoryKey>>,
  devices: DigestDevice[],
  blocks: DigestBlock[],
): ActivityCard {
  const byDomain = new Map<string, number>();
  for (const e of entries) byDomain.set(e.domain, (byDomain.get(e.domain) ?? 0) + e.seconds);
  const perCategory: Record<string, number> = {};
  for (const [domain, seconds] of byDomain) {
    const category = categoryKeyOf(domain, overrides);
    perCategory[category] = (perCategory[category] ?? 0) + seconds;
  }
  const counts = new Map<string, number>();
  for (const b of blocks) counts.set(b.domain, (counts.get(b.domain) ?? 0) + 1);
  const newest = devices
    .filter((d): d is DigestDevice & { lastSeenAt: string } => d.lastSeenAt !== null)
    .sort((a, b) => Date.parse(b.lastSeenAt) - Date.parse(a.lastSeenAt))[0];

  return {
    activeSeconds: [...byDomain.values()].reduce((s, v) => s + v, 0),
    lastConnection: newest ? { browser: newest.browser, at: newest.lastSeenAt } : null,
    topSites: [...byDomain.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, TOP_SITES)
      .map(([domain, seconds]) => ({ domain, seconds, category: categoryKeyOf(domain, overrides) })),
    byCategory: usedCategoryKeys(perCategory)
      .map((category) => ({ category, seconds: perCategory[category] ?? 0 }))
      .sort((a, b) => b.seconds - a.seconds),
    blocked: [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([domain, count]) => ({ domain, count })),
  };
}

export type CardText = {
  /** "Last 24 hours" or "Last 7 days". */
  window: string;
  duration: (seconds: number) => string;
  /** Formats a last-connection time. */
  when: (iso: string) => string;
  /** The family's own categories, for their names. */
  custom: readonly CustomCategory[];
};

export function cardLines(card: ActivityCard, t: CardText): string[] {
  const lines = [
    card.lastConnection ? `Last connected: ${card.lastConnection.browser}, ${t.when(card.lastConnection.at)}` : "Last connected: never",
    card.blocked.length === 0
      ? "Blocked attempts: none"
      : `Blocked attempts: ${card.blocked.map((b) => `${b.domain} × ${b.count}`).join(", ")}`,
  ];
  if (card.byCategory.length > 0) {
    lines.push(`By category: ${card.byCategory.map((c) => `${categoryLabel(c.category, t.custom)} ${t.duration(c.seconds)}`).join(", ")}`);
  }
  return lines;
}

export const escapeHtml = (value: string): string =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

// E-mail clients ignore stylesheets and CSS variables, so the design tokens are inlined as hex values.
const INK = "#1b1b1b";
const INK_2 = "#4a4c50";
const LINE = "#e7e7e4";
const SHELL = "#f3f3f1";
const ACCENT_INK = "#1d4ed8";
const FONT = "font-family:Arial,Helvetica,sans-serif;";
const MONO = "font-family:'Courier New',monospace;text-transform:uppercase;letter-spacing:1px;";

function stat(value: string, label: string, note = ""): string {
  return (
    `<td valign="top" style="padding:16px;border:1px solid ${LINE};${FONT}">` +
    `<div style="font-size:26px;line-height:1.1;color:${INK}">${escapeHtml(value)}</div>` +
    `<div style="font-size:13px;color:${INK_2};margin-top:6px">${escapeHtml(label)}</div>` +
    (note ? `<div style="font-size:11px;color:${INK_2};margin-top:4px">${escapeHtml(note)}</div>` : "") +
    `</td>`
  );
}

function barRow(percent: number, color: string): string {
  const width = Math.max(1, Math.round(percent));
  return (
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:6px"><tr>` +
    `<td style="height:4px;background:${SHELL};border-radius:4px"><div style="width:${width}%;height:4px;background:${color};border-radius:4px"></div></td>` +
    `</tr></table>`
  );
}

export type CardHtml = CardText & { name: string; notes: string[] };

/** The overview's activity card as e-mail-safe HTML (tables and inline styles). */
export function renderCardHtml(card: ActivityCard | null, h: CardHtml): string {
  const head =
    `<div style="${MONO}font-size:11px;color:${ACCENT_INK}">${escapeHtml(h.window)}</div>` +
    `<div style="${FONT}font-size:24px;color:${INK};margin:4px 0 16px">${escapeHtml(h.name)}</div>`;
  const notes = h.notes.map((n) => `<p style="${FONT}font-size:13px;color:${INK_2};margin:8px 0 0">${escapeHtml(n)}</p>`).join("");
  const box = (inner: string) =>
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${LINE};border-radius:16px;margin:0 0 20px;background:#ffffff"><tr><td style="padding:24px">${inner}</td></tr></table>`;
  if (!card) return box(`${head}<p style="${FONT}font-size:14px;color:${INK}">Usage unavailable</p>${notes}`);

  const blockedCount = card.blocked.reduce((s, b) => s + b.count, 0);
  const stats =
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse"><tr>` +
    stat(h.duration(card.activeSeconds), "Active time") +
    (card.lastConnection
      ? stat(card.lastConnection.browser, "Last connected", h.when(card.lastConnection.at))
      : stat("Never connected", "No browser has reported yet")) +
    stat(String(blockedCount), "Blocked attempts") +
    `</tr></table>`;

  const max = card.topSites[0]?.seconds ?? 0;
  const sites = card.topSites.length
    ? card.topSites
        .map(
          (s) =>
            `<tr><td style="${FONT}font-size:14px;color:${INK};padding:8px 0 0">${escapeHtml(s.domain)}</td>` +
            `<td align="right" style="${FONT}font-size:11px;color:${INK_2};padding:8px 8px 0;${MONO}">${escapeHtml(categoryLabel(s.category, h.custom))}</td>` +
            `<td align="right" style="${FONT}font-size:14px;color:${INK_2};padding:8px 0 0;white-space:nowrap">${escapeHtml(h.duration(s.seconds))}</td></tr>` +
            `<tr><td colspan="3">${barRow(max > 0 ? (s.seconds / max) * 100 : 0, categoryColor(s.category))}</td></tr>`,
        )
        .join("")
    : `<tr><td style="${FONT}font-size:14px;color:${INK_2}">No browsing in this period</td></tr>`;
  const categories = card.byCategory
    .map(
      (c) =>
        `<tr><td style="${FONT}font-size:14px;color:${INK};padding:4px 0">` +
        `<span style="display:inline-block;width:10px;height:10px;border-radius:5px;background:${categoryColor(c.category)};margin-right:8px"></span>` +
        `${escapeHtml(categoryLabel(c.category, h.custom))}</td>` +
        `<td align="right" style="${FONT}font-size:14px;color:${INK_2};padding:4px 0">${escapeHtml(h.duration(c.seconds))}</td></tr>`,
    )
    .join("");
  const section = (title: string, rows: string) =>
    `<div style="${FONT}font-size:14px;font-weight:bold;color:${INK};margin:20px 0 4px">${title}</div>` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table>`;
  const blocked = card.blocked.length
    ? card.blocked.map((b) => `${escapeHtml(b.domain)} × ${b.count}`).join(", ")
    : "No blocked attempts";

  return box(
    head +
      stats +
      section("Top sites", sites) +
      (categories ? section("By category", categories) : "") +
      `<p style="${FONT}font-size:13px;color:${INK_2};margin:20px 0 0;padding-top:12px;border-top:1px solid ${LINE}">${blocked}</p>` +
      notes,
  );
}

export function renderDigestHtml(title: string, cards: string[], appUrl: string): string {
  const body = cards.length ? cards.join("") : `<p style="${FONT}">No children in this family yet.</p>`;
  return (
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(title)}</title></head>` +
    `<body style="margin:0;padding:16px;background:#fbfbfa">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;margin:0 auto"><tr><td>` +
    `<h1 style="${FONT}font-size:28px;font-weight:normal;color:${INK};margin:0 0 20px">${escapeHtml(title)}</h1>` +
    body +
    `<p style="${FONT}font-size:13px;color:${INK_2}">${escapeHtml(ACTIVE_TIME_NOTE)}</p>` +
    `<p style="${FONT}font-size:13px;color:${INK_2}">An offline laptop is normal if it was switched off.</p>` +
    `<p style="${FONT}font-size:14px"><a href="${escapeHtml(appUrl)}/dashboard" style="color:${ACCENT_INK}">Open the dashboard</a></p>` +
    `</td></tr></table></body></html>`
  );
}
