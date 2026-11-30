import type { ReactNode } from "react";
import { eyebrow, pageLead, pageTitle } from "./ui";

/** Eyebrow, large title, optional lead line and an action on the right, as on every dashboard screen. */
export function PageHeader({
  kicker,
  title,
  lead,
  action,
}: {
  kicker?: ReactNode;
  title: ReactNode;
  lead?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="mb-8 mt-2 flex flex-wrap items-end justify-between gap-4 sm:mt-6">
      <div className="min-w-0">
        {kicker ? <span className={eyebrow}>{kicker}</span> : null}
        <h1 className={`${pageTitle} mb-0`}>{title}</h1>
        {lead ? <p className={pageLead}>{lead}</p> : null}
      </div>
      {action ? <div className="flex flex-wrap gap-2">{action}</div> : null}
    </div>
  );
}
