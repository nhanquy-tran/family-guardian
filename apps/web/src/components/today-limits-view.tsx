import type { CustomCategory } from "@fg/shared";
import type { ReactElement } from "react";
import { categoryLabel } from "../lib/category-label";
import type { ChildLimits, LimitRow, TodayLimitsResult } from "../lib/today-limits";
import { categoryColor } from "../lib/usage";
import { alertError, bar, card, eyebrow, link, muted } from "./ui";

function headlineOf(rows: LimitRow[], custom: readonly CustomCategory[]): string {
  if (rows.length === 0) return "No daily limits";
  const reached = rows.filter((r) => r.reached);
  if (reached.length === 0) return "Within limits";
  if (reached.length === 1) return `${categoryLabel(reached[0]!.category, custom)} limit reached`;
  return `${reached.length} limits reached`;
}

function Card({ child, custom }: { child: ChildLimits; custom: readonly CustomCategory[] }): ReactElement {
  const rules = `/dashboard/children/${encodeURIComponent(child.childId)}/rules`;
  return (
    <section className={`${card} space-y-5`}>
      <div>
        <span className={eyebrow}>Today&apos;s limits · {child.name}</span>
        <h2 className="text-[22px] font-normal tracking-[-0.02em] text-ink">{headlineOf(child.rows, custom)}</h2>
      </div>
      {child.rows.length > 0 ? (
        <ul className="space-y-4">
          {child.rows.map((r) => {
            const used = Math.floor(r.usedSeconds / 60);
            const percent = Math.min(100, (r.usedSeconds / (r.minutesPerDay * 60)) * 100);
            return (
              <li key={r.category}>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <span aria-hidden className="size-2.5 shrink-0 rounded-pill" style={{ backgroundColor: categoryColor(r.category) }} />
                  <span className="min-w-0 flex-1 text-ink">{categoryLabel(r.category, custom)}</span>
                  <span className={`tabular-nums ${r.reached ? "font-medium text-ink" : "text-ink-2"}`}>
                    {used} of {r.minutesPerDay} min
                  </span>
                </div>
                <div className={bar} aria-hidden>
                  <div className="h-full rounded-pill" style={{ width: `${percent}%`, backgroundColor: categoryColor(r.category) }} />
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
      {child.allowedHours ? (
        <p className={muted}>
          Browsing allowed {child.allowedHours.start} to {child.allowedHours.end}.
        </p>
      ) : null}
      <div className="border-t border-line pt-4">
        <a href={rules} className={link}>
          {child.rows.length === 0 ? `Set limits for ${child.name}` : "Rules & limits"}
        </a>
      </div>
    </section>
  );
}

export function TodayLimitsView({ result }: { result: TodayLimitsResult }): ReactElement | null {
  if (result.status === "error") {
    return (
      <p role="alert" className={alertError}>
        Could not load today&apos;s limits.
      </p>
    );
  }
  if (result.children.length === 0) return null;
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      {result.children.map((child) => (
        <Card key={child.childId} child={child} custom={result.custom ?? []} />
      ))}
    </div>
  );
}
