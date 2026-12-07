import { resolveTimezone } from "@fg/shared";
import Link from "next/link";
import { Suspense } from "react";
import { FocusOverviewView } from "../../components/focus-overview-view";
import { InviteBanner } from "../../components/invite-banner";
import { PageHeader } from "../../components/page-header";
import { RecentActivityView } from "../../components/recent-activity-view";
import { TodayLimitsView } from "../../components/today-limits-view";
import { alertError, buttonPrimary } from "../../components/ui";
import { loadPendingInvite } from "../../lib/family-parents";
import { loadFocusOverview } from "../../lib/focus-overview";
import { loadRecentActivity, onlineSummary } from "../../lib/recent-activity";
import { createClient } from "../../lib/supabase/server";
import { formatDayHeading } from "../../lib/time/local-time";
import { loadTodayLimits } from "../../lib/today-limits";
import { acceptInviteAction } from "./actions";
import { TimezoneCapture } from "./timezone-capture";
import { TimezoneSync } from "./usage/[childId]/timezone-sync";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const query = await searchParams;
  const raw = Array.isArray(query.tz) ? query.tz[0] : query.tz;
  const tz = resolveTimezone(raw ?? null);
  const now = new Date();
  const client = await createClient();
  const [overview, recent, limits, invitedTo] = await Promise.all([
    loadFocusOverview(client, tz, now),
    loadRecentActivity(client, tz, now),
    loadTodayLimits(client, tz, now),
    loadPendingInvite(client),
  ]);
  const inviteError = Array.isArray(query.invite_error) ? query.invite_error[0] : query.invite_error;
  const status = recent.status === "ok" ? onlineSummary(recent.children) : null;
  return (
    <div className="space-y-6">
      <Suspense>
        <TimezoneSync />
      </Suspense>
      <TimezoneCapture />
      <InviteBanner familyName={invitedTo} error={inviteError} action={acceptInviteAction} />
      <PageHeader
        kicker={formatDayHeading(now, tz)}
        title="Overview"
        lead={status}
        action={
          <Link href="/dashboard/categories" className={buttonPrimary}>
            Check a website
          </Link>
        }
      />
      <RecentActivityView result={recent} now={now} />
      <TodayLimitsView result={limits} />
      {overview.status === "error" ? (
        <p role="alert" className={alertError}>Could not load</p>
      ) : (
        <FocusOverviewView items={overview.children} />
      )}
    </div>
  );
}
