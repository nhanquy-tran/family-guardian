import { ActionForm } from "../../../components/action-form";
import { ParentsCard } from "../../../components/parents-card";
import { alertError, buttonPrimary, card, input, pageTitle, pillGreen } from "../../../components/ui";
import { WeeklyReportForm } from "../../../components/weekly-report-form";
import { loadWeeklyReportSetting } from "../../../lib/digest/settings";
import { appBaseUrl, loadFamilyParents } from "../../../lib/family-parents";
import { createClient } from "../../../lib/supabase/server";
import {
  cancelInviteAction,
  inviteParentAction,
  removeParentAction,
  saveDigestSettingsAction,
  saveWeeklyReportAction,
} from "./actions";
import { TimezoneField } from "./timezone-field";

type Param = string | string[] | undefined;
type SearchParams = Promise<{ error?: Param; saved?: Param; invited?: Param; parents_error?: Param; removeParent?: Param }>;

const first = (value: Param) => (Array.isArray(value) ? value[0] : value);

function inviteNotice(value: Param): "sent" | "nomail" | undefined {
  const invited = first(value);
  if (invited === "nomail") return "nomail";
  return invited ? "sent" : undefined;
}

type FamilyDigest = { digest_frequency: "daily" | "weekly"; digest_hour: number; timezone: string };

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const client = await createClient();
  const { data } = await client.from("families").select("digest_frequency, digest_hour, timezone").maybeSingle();
  const family = data as FamilyDigest | null;
  const frequency = family?.digest_frequency ?? "daily";
  const hour = family?.digest_hour ?? 8;
  const error = first(params.error);
  const [report, parents] = await Promise.all([loadWeeklyReportSetting(client), loadFamilyParents(client, new Date())]);

  return (
    <div className="space-y-6">
      <h1 className={pageTitle}>Settings</h1>
      <ActionForm action={saveDigestSettingsAction} className={`${card} max-w-md space-y-4`}>
        <fieldset className="space-y-2">
          <legend className="font-medium">E-mail digest</legend>
          <label className="flex items-center gap-2">
            <input type="radio" name="frequency" value="daily" defaultChecked={frequency === "daily"} />
            Daily
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="frequency" value="weekly" defaultChecked={frequency === "weekly"} />
            Weekly (Monday)
          </label>
        </fieldset>
        <div className="space-y-1">
          <label htmlFor="hour" className="block font-medium">
            Send at
          </label>
          <select id="hour" name="hour" defaultValue={String(hour)} className={input}>
            {Array.from({ length: 24 }, (_, h) => (
              <option key={h} value={h}>
                {String(h).padStart(2, "0")}:00
              </option>
            ))}
          </select>
        </div>
        <TimezoneField fallback={family?.timezone ?? "UTC"} />
        <p className="text-sm text-ink-2">
          All parents of the family receive the digest. Times use the timezone of the browser you save from. Changes apply from the next digest.
        </p>
        <button type="submit" className={buttonPrimary}>
          Save
        </button>
        {first(params.saved) ? <p role="status" className={pillGreen}>Saved</p> : null}
        {error ? (
          <p role="alert" className={alertError}>
            {error === "invalid" ? "Please check the values" : "Could not save"}
          </p>
        ) : null}
      </ActionForm>
      {report.ok ? (
        <WeeklyReportForm enabled={report.enabled} action={saveWeeklyReportAction} />
      ) : (
        <p role="alert" className={alertError}>
          Could not load the weekly report setting
        </p>
      )}
      <ParentsCard
        data={parents}
        notice={inviteNotice(params.invited)}
        error={first(params.parents_error)}
        confirmRemoveId={first(params.removeParent) ?? null}
        signInUrl={`${appBaseUrl(process.env)}/login`}
        inviteAction={inviteParentAction}
        cancelAction={cancelInviteAction}
        removeAction={removeParentAction}
      />
    </div>
  );
}
