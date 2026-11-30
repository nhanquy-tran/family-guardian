import Link from "next/link";
import type { ReactElement } from "react";
import type { ChildFocus, TrendDay } from "../lib/focus-overview";
import { alertError, card, eyebrow, link, muted, statLabel } from "./ui";

export type FocusOverviewViewProps = { items: ChildFocus[] };

export function formatDuration(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h} h ${String(m).padStart(2, "0")} min` : `${m} min`;
}

function Trend({ trend }: { trend: TrendDay[] }): ReactElement {
  const last = trend.length - 1;
  return (
    <ul className="grid grid-cols-7 items-end gap-2" aria-label="Last 7 days">
      {trend.map((d, i) => (
        <li key={d.day} className="flex flex-col items-center gap-1.5 text-xs">
          <div className="flex h-24 w-full max-w-11 items-end overflow-hidden rounded-sm bg-shell">
            {d.score === null ? null : (
              <div className={`w-full rounded-sm ${i === last ? "bg-accent" : "bg-accent-soft"}`} style={{ height: `${d.score}%` }} />
            )}
          </div>
          <span className="tabular-nums text-ink">{d.score === null ? "no data" : d.score}</span>
          <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-ink-2">{d.day.slice(5)}</span>
        </li>
      ))}
    </ul>
  );
}

function Card({ child }: { child: ChildFocus }): ReactElement {
  const { result } = child;
  const configured = child.categories.length > 0 || child.extraDomains.length > 0;
  const homework = `/dashboard/children/${encodeURIComponent(child.id)}/homework`;
  return (
    <section className={`${card} space-y-5`}>
      <div>
        <span className={eyebrow}>Homework focus</span>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[22px] font-normal tracking-[-0.02em] text-ink">{child.name}</h2>
          {configured && !result.error && result.today.score !== null ? (
            <p className="tabular-nums">
              <span className="text-[40px] leading-none tracking-[-0.03em] text-ink">{result.today.score}</span>
              <span className="text-sm text-ink-2"> focus score today</span>
            </p>
          ) : null}
        </div>
      </div>
      {result.error ? (
        <p role="alert" className={alertError}>Could not load</p>
      ) : !configured ? (
        <p>
          <a href={homework} className={link}>
            Choose what counts as homework
          </a>
        </p>
      ) : (
        <>
          {result.today.score === null ? <p className={muted}>No activity today</p> : null}
          <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-md border border-line bg-line">
            {[
              ["Homework", formatDuration(result.today.homeworkSeconds)],
              ["Other", formatDuration(result.today.otherSeconds)],
              ["Switches", String(result.today.switches)],
            ].map(([term, value]) => (
              <div key={term} className="flex min-w-0 flex-col-reverse bg-card p-3 sm:p-4">
                <dt className={`${statLabel} mt-1`}>{term}</dt>
                <dd className="block text-[24px] leading-none tracking-[-0.03em] tabular-nums text-ink">{value}</dd>
              </div>
            ))}
          </dl>
          <Trend trend={result.trend} />
        </>
      )}
      <div className="flex flex-wrap gap-x-5 gap-y-2 border-t border-line pt-4">
        <Link href={`/dashboard/usage/${encodeURIComponent(child.id)}`} className={link}>
          View usage for {child.name}
        </Link>
        <a href={homework} className={link}>
          Homework settings
        </a>
      </div>
    </section>
  );
}

export function FocusOverviewView({ items }: FocusOverviewViewProps): ReactElement {
  if (items.length === 0) {
    return (
      <p className="text-sm">
        No children yet. <Link href="/dashboard/children" className={link}>Add a child</Link>
      </p>
    );
  }
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {items.map((child) => (
          <Card key={child.id} child={child} />
        ))}
      </div>
      <p className={muted}>
        How is this calculated? The score is the share of active time spent on homework sites, minus up to 20 points
        for frequent switching between homework and other sites. Days without activity have no score.
      </p>
    </div>
  );
}
