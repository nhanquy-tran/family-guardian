import { DeviceList } from "../../../components/device-list";
import { PageHeader } from "../../../components/page-header";
import { buttonPrimary } from "../../../components/ui";
import Link from "next/link";
import { listDevicesByChild } from "../../../lib/devices/devices";
import { createClient } from "../../../lib/supabase/server";
import { removeDeviceAction, renameDeviceAction } from "./actions";

type SearchParams = Promise<{ error?: string | string[]; remove?: string | string[] }>;

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const client = await createClient();
  const groups = await listDevicesByChild(client);
  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Browsers"
        title="Devices"
        lead="A browser is active when it reported in the last 3 minutes, and offline after 15 minutes without a report."
        action={
          <Link href="/dashboard/children" className={buttonPrimary}>
            Pair a browser
          </Link>
        }
      />
      <DeviceList
        groups={groups ?? []}
        now={new Date()}
        error={groups === null ? "load" : first(params.error)}
        confirmRemoveId={first(params.remove) ?? null}
        renameAction={renameDeviceAction}
        removeAction={removeDeviceAction}
      />
    </div>
  );
}
