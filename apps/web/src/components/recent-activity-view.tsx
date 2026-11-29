import { CATEGORIES, type Category } from "@fg/shared";
import type { ReactElement } from "react";
import { browserLabel, formatLastSeen } from "../lib/devices/status";
import type { ChildRecent, RecentResult } from "../lib/recent-activity";
import { formatDuration } from "../lib/usage";
import { LocalTime } from "./local-time";
import { alertError, card, cardTitle, pillGreen, pillGrey } from "./ui";

const label = (c: Category) => c.charAt(0).toUpperCase() + c.slice(1);

function ChildCard({ child, now }: { child: ChildRecent; now: Date }) {
  const categories = CATEGORIES.filter((c) => child.byCategory[c] > 0).sort((a, b) => child.byCategory[b] - child.byCategory[a]);
  return (
    <section className={`${card} space-y-4`} aria-label={`Last 12 hours for ${child.name}`}>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className={cardTitle}>{child.name}</h2>
        <span className="text-sm text-ink-2">Last 12 hours</span>
        <span className={child.activeNow ? pillGreen : pillGrey}>{child.activeNow ? "Active now" : "Not active"}</span>
      </div>

      <p className="text-sm">
        {child.lastConnection ? (
          <>
            Last connected {formatLastSeen(child.lastConnection.at, now)} on {browserLabel(child.lastConnection.browser)} (
            <LocalTime iso={child.lastConnection.at} />)
          </>
        ) : (
          "Never connected"
        )}
      </p>

      {child.activeSeconds === 0 ? (
        <p className="text-sm text-ink-2">No browsing in the last 12 hours</p>
      ) : (
        <>
          <p className="text-sm">
            Active {formatDuration(child.activeSeconds)}
            {child.lastBrowsing ? (
              <>
                , last browsing <LocalTime iso={child.lastBrowsing} />
              </>
            ) : null}
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="min-w-0">
              <h3 className="mb-1 text-sm font-medium">Top sites</h3>
              <ol className="space-y-1">
                {child.topSites.map((s) => (
                  <li key={s.domain} className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="min-w-0 flex-1 truncate">{s.domain}</span>
                    <span className={pillGrey}>{label(s.category)}</span>
                    <span>{formatDuration(s.seconds)}</span>
                  </li>
                ))}
              </ol>
            </div>
            <div className="min-w-0">
              <h3 className="mb-1 text-sm font-medium">By category</h3>
              <ul className="space-y-1">
                {categories.map((c) => (
                  <li key={c} className="flex justify-between gap-2 text-sm">
                    <span>{label(c)}</span>
                    <span>{formatDuration(child.byCategory[c])}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </>
      )}

      <div className="text-sm">
        <h3 className="mb-1 font-medium">Blocked</h3>
        {child.blocked.length === 0 ? (
          <p className="text-ink-2">No blocked attempts</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {child.blocked.map((b) => (
              <li key={b.domain} className={pillGrey}>
                {b.domain} × {b.count}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-wrap gap-4 text-sm">
        <a href={`/dashboard/usage/${child.childId}`} className="text-accent-ink underline">View usage</a>
        <a href={`/dashboard/children/${child.childId}/rules`} className="text-accent-ink underline">Rules &amp; limits</a>
      </div>
    </section>
  );
}

export function RecentActivityView({ result, now }: { result: RecentResult; now: Date }): ReactElement {
  if (result.status === "error") {
    return <p role="alert" className={alertError}>Recent activity could not be loaded. Try again.</p>;
  }
  return (
    <div className="space-y-4">
      {result.children.map((child) => (
        <ChildCard key={child.childId} child={child} now={now} />
      ))}
    </div>
  );
}
