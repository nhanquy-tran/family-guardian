import { ACTIVE_TIME_NOTE } from "../lib/active-time";
import type { CustomCategory } from "@fg/shared";
import type { ReactElement } from "react";
import { categoryLabel } from "../lib/category-label";
import { browserLabel, formatLastSeen } from "../lib/devices/status";
import type { ChildRecent, RecentResult } from "../lib/recent-activity";
import { categoryColor, formatDuration, usedCategoryKeys } from "../lib/usage";
import { LocalTime } from "./local-time";
import { alertError, buttonSecondary, card, eyebrow, pillGrey, pillLive, statLabel, statValue } from "./ui";

function Tile({ value, label, children }: { value: string; label: string; children?: ReactElement | null }) {
  return (
    <div className="min-w-0 bg-card p-5">
      <span className={statValue}>{value}</span>
      <span className={statLabel}>{label}</span>
      {children}
    </div>
  );
}

function ChildCard({ child, now, custom }: { child: ChildRecent; now: Date; custom: readonly CustomCategory[] }) {
  const seconds = (c: string) => child.byCategory[c] ?? 0;
  const categories = usedCategoryKeys(child.byCategory).sort((a, b) => seconds(b) - seconds(a));
  const topSeconds = child.topSites[0]?.seconds ?? 0;
  const blockedTotal = child.blocked.reduce((s, b) => s + b.count, 0);
  return (
    <article className={`${card} space-y-6`} aria-label={`Last 24 hours for ${child.name}`}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <span className={eyebrow}>Last 24 hours</span>
          <h2 className="text-[28px] font-normal leading-none tracking-[-0.03em] text-ink">{child.name}</h2>
        </div>
        <span className={child.activeNow ? pillLive : pillGrey}>{child.activeNow ? "Active now" : "Not active"}</span>
      </div>

      <div className="grid gap-px overflow-hidden rounded-md border border-line bg-line sm:grid-cols-3">
        <Tile value={formatDuration(child.activeSeconds)} label="Active time">
          {child.lastBrowsing ? (
            <span className="mt-1 block text-xs text-ink-2">
              Last browsing <LocalTime iso={child.lastBrowsing} />
            </span>
          ) : null}
        </Tile>
        <Tile
          value={child.lastConnection ? formatLastSeen(child.lastConnection.at, now) : "Never connected"}
          label={child.lastConnection ? `Last connected on ${browserLabel(child.lastConnection.browser)}` : "No browser has reported yet"}
        >
          {child.lastConnection ? (
            <span className="mt-1 block text-xs text-ink-2">
              <LocalTime iso={child.lastConnection.at} />
            </span>
          ) : null}
        </Tile>
        <Tile value={String(blockedTotal)} label={blockedTotal === 1 ? "Blocked attempt" : "Blocked attempts"} />
      </div>

      {child.activeSeconds === 0 ? (
        <p className="text-sm text-ink-2">No browsing in the last 24 hours</p>
      ) : (
        <div className="grid gap-8 sm:grid-cols-2">
          <section className="min-w-0">
            <h3 className="mb-3 text-sm font-medium text-ink">Top sites</h3>
            <ol className="space-y-3">
              {child.topSites.map((s) => (
                <li key={s.domain} className="text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="min-w-0 flex-1 truncate text-ink">{s.domain}</span>
                    <span className={pillGrey}>{categoryLabel(s.category, custom)}</span>
                    <span className="tabular-nums text-ink-2">{formatDuration(s.seconds)}</span>
                  </div>
                  <div className="mt-1.5 h-1 overflow-hidden rounded-pill bg-shell" aria-hidden>
                    <div
                      className="h-full rounded-pill"
                      style={{ width: `${topSeconds ? Math.max(4, (s.seconds / topSeconds) * 100) : 0}%`, backgroundColor: categoryColor(s.category) }}
                    />
                  </div>
                </li>
              ))}
            </ol>
          </section>
          <section className="min-w-0">
            <h3 className="mb-3 text-sm font-medium text-ink">By category</h3>
            <ul className="space-y-2.5">
              {categories.map((c) => (
                <li key={c} className="flex items-center gap-2.5 text-sm">
                  <span aria-hidden className="size-2.5 shrink-0 rounded-pill" style={{ backgroundColor: categoryColor(c) }} />
                  <span className="flex-1 text-ink">{categoryLabel(c, custom)}</span>
                  <span className="tabular-nums text-ink-2">{formatDuration(seconds(c))}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}

      <div className="flex flex-col gap-4 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 text-sm">
          <h3 className="sr-only">Blocked</h3>
          {child.blocked.length === 0 ? (
            <p className="text-ink-2">No blocked attempts</p>
          ) : (
            <ul className="flex flex-wrap gap-2" aria-label="Blocked attempts">
              {child.blocked.map((b) => (
                <li key={b.domain} className={pillGrey}>
                  {b.domain} × {b.count}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`/dashboard/usage/${child.childId}`} className={buttonSecondary}>View usage</a>
          <a href={`/dashboard/children/${child.childId}/rules`} className={buttonSecondary}>Rules &amp; limits</a>
        </div>
      </div>
    </article>
  );
}

export function RecentActivityView({ result, now }: { result: RecentResult; now: Date }): ReactElement {
  if (result.status === "error") {
    return <p role="alert" className={alertError}>Recent activity could not be loaded. Try again.</p>;
  }
  return (
    <div className="space-y-6">
      {result.children.map((child) => (
        <ChildCard key={child.childId} child={child} now={now} custom={result.custom ?? []} />
      ))}
      {result.children.length > 0 ? <p className="text-sm text-ink-2">{ACTIVE_TIME_NOTE}</p> : null}
    </div>
  );
}
