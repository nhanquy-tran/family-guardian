"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { captureFamilyTimezone, saveDigestSettings, saveWeeklyReportSetting } from "../../../lib/digest/settings";
import { appBaseUrl, cancelInvite, inviteMailer, inviteParent, removeParent } from "../../../lib/family-parents";
import { createClient } from "../../../lib/supabase/server";

const PATH = "/dashboard/settings";

function field(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export async function saveDigestSettingsAction(formData: FormData): Promise<void> {
  const hour = field(formData, "hour");
  const client = await createClient();
  const result = await saveDigestSettings(client, {
    frequency: field(formData, "frequency"),
    hour: hour === "" ? Number.NaN : Number(hour),
    timezone: field(formData, "timezone"),
  });
  revalidatePath(PATH);
  redirect(result.ok ? `${PATH}?saved=1` : `${PATH}?error=${result.error}`);
}

export async function saveWeeklyReportAction(formData: FormData): Promise<void> {
  const result = await saveWeeklyReportSetting(await createClient(), formData.get("weekly_report") === "on");
  revalidatePath(PATH);
  redirect(result.ok ? `${PATH}?saved=1` : `${PATH}?error=${result.error}`);
}

export async function inviteParentAction(formData: FormData): Promise<void> {
  const result = await inviteParent(await createClient(), {
    email: field(formData, "email"),
    mailer: inviteMailer(process.env),
    appUrl: appBaseUrl(process.env),
  });
  revalidatePath(PATH);
  if (!result.ok) redirect(`${PATH}?parents_error=${result.error}`);
  redirect(`${PATH}?invited=${result.mailed ? "1" : "nomail"}`);
}

export async function cancelInviteAction(formData: FormData): Promise<void> {
  const result = await cancelInvite(await createClient(), field(formData, "inviteId"));
  revalidatePath(PATH);
  redirect(result.ok ? PATH : `${PATH}?parents_error=${result.error}`);
}

export async function removeParentAction(formData: FormData): Promise<void> {
  const result = await removeParent(await createClient(), field(formData, "userId"));
  revalidatePath(PATH);
  redirect(result.ok ? PATH : `${PATH}?parents_error=${result.error}`);
}

export async function captureTimezoneAction(timezone: string): Promise<void> {
  await captureFamilyTimezone(await createClient(), timezone);
}
