import { ACTIVE_TIME_NOTE } from "../../../../lib/active-time";
import {
  buildTimeline,
  categoryKeyOf,
  CATEGORIES,
  summarizeDay,
  summarizeWeek,
  type CategoryKey,
  type CustomCategory,
  type SiteSummary,
} from "@fg/shared";
import type { ReactElement } from "react";
import { categoryLabel } from "../../../../lib/category-label";
import {
  barSegments,
  categoryColor,
  formatDuration,
  usedCategoryKeys,
  USAGE_ERROR_TEXT,
  type UsageResult,
  type UsageView as View,
} from "../../../../lib/usage";
import { alertError, card, cardTitle, pillGrey } from "../../../../components/ui";

const emptyCategories = (): Record<CategoryKey, number> => Object.fromEntries(CATEGORIES.map((c) => [c, 0]));

function Legend({ byCategory, custom }: { byCategory: Readonly<Record<CategoryKey, number>>; custom: readonly CustomCategory[] }) {
  return (
    <ul className="space-y-1">
      {usedCategoryKeys(byCategory).map((c) => (
        <li key={c} className="flex items-center gap-2 text-sm">
          <span aria-hidden className="inline-block h-3 w-3 rounded-sm" style={{ backgroundColor: categoryColor(c) }} />
          <span>{categoryLabel(c, custom)}</span>
          <span className="ml-auto">{formatDuration(byCategory[c] ?? 0)}</span>
        </li>
      ))}
    </ul>
  );
}

function Sites({
  sites,
  overrides,
  custom,
}: {
  sites: SiteSummary[];
  overrides: Readonly<Record<string, CategoryKey>>;
  custom: readonly CustomCategory[];
}) {
  return (
    <section className={card}>
      <h2 className={cardTitle}>Top sites</h2>
      {sites.length === 0 ? (
        <p className="text-sm text-ink-2">No activity yet.</p>
      ) : (
        <ol className="space-y-1">
          {sites.map((s) => (
            <li key={s.domain} className="flex flex-wrap gap-2 text-sm">
              <span className="min-w-0 flex-1 truncate">{s.domain}</span>
              <span className={pillGrey}>{categoryLabel(categoryKeyOf(s.domain, overrides), custom)}</span>
              <span>{formatDuration(s.seconds)}</span>
              <span className="w-10 text-right">{s.share} %</span>
              <a href={`/dashboard/categories?domain=${encodeURIComponent(s.domain)}`} className="text-accent-ink underline">
                Change category
              </a>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

const hhmm = (minuteOfDay: number) =>
  `${String(Math.floor(minuteOfDay / 60)).padStart(2, "0")}:${String(minuteOfDay % 60).padStart(2, "0")}`;

export function UsageView({
  result,
  view,
  tz,
  today,
}: {
  result: UsageResult;
  view: View;
  tz: string;
  today: string;
}): ReactElement {
  if (result.status !== "ok") return <p role="alert" className={alertError}>{USAGE_ERROR_TEXT}</p>;
  const custom = result.custom ?? [];

  if (view === "week") {
    const week = summarizeWeek(result.days, tz, today, result.overrides);
    const max = Math.max(...week.days.map((d) => d.totalSeconds));
    const total = week.days.reduce((sum, d) => sum + d.totalSeconds, 0);
    const byCategory = emptyCategories();
    for (const d of week.days) for (const [c, s] of Object.entries(d.byCategory)) byCategory[c] = (byCategory[c] ?? 0) + s;
    return (
      <div className="space-y-6">
        <p className="text-sm">Total this week: {formatDuration(total)}</p>
        <p className="text-sm text-ink-2">{ACTIVE_TIME_NOTE}</p>
        <ul className="space-y-2">
          {week.days.map((d) => (
            <li key={d.day} className="text-sm">
              <div className="flex justify-between">
                <span>{d.day}</span>
                <span>{formatDuration(d.totalSeconds)}</span>
              </div>
              <div className="flex h-4 w-full overflow-hidden rounded-sm bg-shell">
                {barSegments(d.byCategory, max).map((s) => (
                  <div
                    key={s.category}
                    title={categoryLabel(s.category, custom)}
                    style={{ width: `${s.widthPercent}%`, backgroundColor: categoryColor(s.category) }}
                  />
                ))}
              </div>
            </li>
          ))}
        </ul>
        <Legend byCategory={byCategory} custom={custom} />
        <Sites sites={week.topSites} overrides={result.overrides} custom={custom} />
      </div>
    );
  }

  const day = summarizeDay(result.days, result.overrides);
  const slots = buildTimeline(result.timeline, tz, today, result.overrides);
  return (
    <div className="space-y-6">
      <p className="text-lg">Total active time: {formatDuration(day.totalSeconds)}</p>
      <p className="text-sm text-ink-2">{ACTIVE_TIME_NOTE}</p>
      <section className={card}>
        <h2 className={cardTitle}>By category</h2>
        <Legend byCategory={day.byCategory} custom={custom} />
      </section>
      <section className={card}>
        <h2 className={cardTitle}>Day timeline</h2>
        <div className="relative h-6 w-full overflow-hidden rounded-sm bg-shell">
          {slots.map((s) => (
            <div
              key={s.minuteOfDay}
              title={`${hhmm(s.minuteOfDay)} ${categoryLabel(s.category, custom)}`}
              className="absolute top-0 h-full"
              style={{
                left: `${(s.minuteOfDay / 1440) * 100}%`,
                width: `${100 / 1440}%`,
                minWidth: 1,
                backgroundColor: categoryColor(s.category),
              }}
            />
          ))}
        </div>
        <div className="mt-1 flex justify-between text-xs text-ink-2">
          <span>00:00</span>
          <span>12:00</span>
          <span>24:00</span>
        </div>
      </section>
      <Sites sites={day.topSites} overrides={result.overrides} custom={custom} />
    </div>
  );
}
