import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { DASHBOARD_NAV, DashboardNav } from "./dashboard-nav";
import { NavigationOverlay } from "./navigation-overlay";
import { buttonSecondary, container, navLink } from "./ui";

export { DASHBOARD_NAV };

export function DashboardShell({
  familyName,
  currentPath,
  children,
}: {
  familyName: string;
  currentPath?: string;
  children?: ReactNode;
}) {
  return (
    <div className={container}>
      <header className="sticky top-0 z-10 -mx-4 -mt-4 mb-8 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-line bg-ground/85 px-4 py-3 backdrop-blur sm:-mx-8 sm:-mt-8 sm:px-8">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="flex items-center gap-2.5 text-[17px] font-medium tracking-[-0.03em] text-ink">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icon.svg" alt="" width={26} height={26} loading="lazy" />
            Family Guardian
          </span>
          <DashboardNav currentPath={currentPath} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[12px] uppercase tracking-[0.06em] text-ink-2">{familyName}</span>
          <Link href="/dashboard/settings" className={navLink}>
            Settings
          </Link>
          <form method="post" action="/auth/sign-out">
            <button type="submit" className={buttonSecondary}>
              Sign out
            </button>
          </form>
        </div>
      </header>
      <main>{children}</main>
      <Suspense>
        <NavigationOverlay />
      </Suspense>
    </div>
  );
}
