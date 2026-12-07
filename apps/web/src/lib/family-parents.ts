import type { SupabaseClient } from "@supabase/supabase-js";
import type { Mailer, OfflineMessage } from "./alerts/offline";
import { createResendMailer } from "./alerts/resend";
import { SITE_URL } from "./site";

export type FamilyParent = { userId: string; email: string; joinedAt: string; you: boolean };
export type FamilyInvite = { id: string; email: string; createdAt: string; expiresAt: string };
export type ParentsData = { ok: true; parents: FamilyParent[]; invites: FamilyInvite[] } | { ok: false };

export type InviteError = "invalid-email" | "already-invited" | "too-many" | "failed";
export type AcceptStatus = "joined" | "family_not_empty" | "no_invite" | "failed";

type ParentRow = { user_id: string; email: string; joined_at: string };
type InviteRow = { id: string; email: string; created_at: string; expires_at: string };
type FamilyRef = { name: string | null };
type Env = Record<string, string | undefined>;

const EMAIL_SHAPE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function normalizeInviteEmail(raw: string): string | null {
  const email = raw.trim().toLowerCase();
  return email.length <= 254 && EMAIL_SHAPE.test(email) ? email : null;
}

export async function loadFamilyParents(client: SupabaseClient, now: Date): Promise<ParentsData> {
  const [{ data: auth }, parents, invites] = await Promise.all([
    client.auth.getUser(),
    client.rpc("family_parents"),
    client
      .from("family_invites")
      .select("id, email, created_at, expires_at")
      .is("accepted_at", null)
      .gt("expires_at", now.toISOString())
      .order("created_at"),
  ]);
  const me = auth.user?.id;
  if (!me || parents.error || invites.error || !parents.data || !invites.data) return { ok: false };
  return {
    ok: true,
    parents: (parents.data as ParentRow[]).map((p) => ({ userId: p.user_id, email: p.email, joinedAt: p.joined_at, you: p.user_id === me })),
    invites: (invites.data as InviteRow[]).map((i) => ({ id: i.id, email: i.email, createdAt: i.created_at, expiresAt: i.expires_at })),
  };
}

export function inviteMessage(input: { inviterEmail: string | undefined; familyName: string; invitedEmail: string; appUrl: string }): OfflineMessage {
  const inviter = input.inviterEmail || "A parent";
  const family = input.familyName || "their family";
  return {
    to: input.invitedEmail,
    subject: "You were invited to Family Guardian",
    text: `${inviter} invited you to follow ${family} on Family Guardian. Sign in with Google as ${input.invitedEmail} at ${input.appUrl}/login`,
  };
}

const INSERT_ERRORS: Record<string, InviteError> = { "23505": "already-invited", "23514": "too-many" };

async function callerFamily(client: SupabaseClient, userId: string): Promise<{ id: string; name: string } | null> {
  const { data, error } = await client.from("parents").select("family_id, families(name)").eq("user_id", userId).maybeSingle();
  if (error || !data) return null;
  const row = data as { family_id: string; families: FamilyRef | FamilyRef[] | null };
  const family = Array.isArray(row.families) ? row.families[0] : row.families;
  return { id: row.family_id, name: family?.name ?? "" };
}

/** Saves the invite, then sends one e-mail; a failed e-mail keeps the invite (`mailed: false`). */
export async function inviteParent(
  client: SupabaseClient,
  input: { email: string; mailer: Mailer | null; appUrl: string },
): Promise<{ ok: true; mailed: boolean } | { ok: false; error: InviteError }> {
  const email = normalizeInviteEmail(input.email);
  if (!email) return { ok: false, error: "invalid-email" };
  const { data: auth } = await client.auth.getUser();
  const user = auth.user;
  if (!user) return { ok: false, error: "failed" };
  const family = await callerFamily(client, user.id);
  if (!family) return { ok: false, error: "failed" };
  const { data, error } = await client
    .from("family_invites")
    .insert({ family_id: family.id, email, invited_by: user.id })
    .select("id");
  if (error) return { ok: false, error: INSERT_ERRORS[error.code ?? ""] ?? "failed" };
  if (!data || data.length === 0) return { ok: false, error: "failed" };
  if (!input.mailer) return { ok: true, mailed: false };
  const sent = await input.mailer.send(
    inviteMessage({ inviterEmail: user.email, familyName: family.name, invitedEmail: email, appUrl: input.appUrl }),
  );
  return { ok: true, mailed: sent.ok };
}

export async function cancelInvite(client: SupabaseClient, id: string): Promise<{ ok: true } | { ok: false; error: "failed" }> {
  const { data, error } = await client.from("family_invites").delete().eq("id", id).select("id");
  if (error || !data || data.length === 0) return { ok: false, error: "failed" };
  return { ok: true };
}

export async function removeParent(client: SupabaseClient, userId: string): Promise<{ ok: true } | { ok: false; error: "self" | "failed" }> {
  const { data, error } = await client.rpc("remove_family_parent", { p_user_id: userId });
  if (!error && data === "removed") return { ok: true };
  return { ok: false, error: !error && data === "self" ? "self" : "failed" };
}

/** The inviting family's name when the caller can join it now; null otherwise, also on errors (no banner). */
export async function loadPendingInvite(client: SupabaseClient): Promise<string | null> {
  const { data, error } = await client.rpc("pending_family_invite");
  if (error || !Array.isArray(data)) return null;
  const row = data[0] as { family_name: string } | undefined;
  return row?.family_name ?? null;
}

const ACCEPT_STATUSES: readonly string[] = ["joined", "family_not_empty", "no_invite"];

export async function acceptInvite(client: SupabaseClient): Promise<AcceptStatus> {
  const { data, error } = await client.rpc("accept_family_invite");
  if (error || typeof data !== "string" || !ACCEPT_STATUSES.includes(data)) return "failed";
  return data as AcceptStatus;
}

export function appBaseUrl(env: Env): string {
  return (env.APP_URL || SITE_URL).replace(/\/+$/, "");
}

export function inviteMailer(env: Env): Mailer | null {
  const apiKey = env.RESEND_API_KEY;
  const from = env.ALERT_FROM_EMAIL;
  return apiKey && from ? createResendMailer({ apiKey, from }) : null;
}

const PARENTS_MESSAGES: Record<string, string> = {
  "invalid-email": "Please enter a valid e-mail address.",
  "already-invited": "This person is already invited or already a parent of the family.",
  "too-many": "A family can have at most 5 open invites. Cancel one first.",
  self: "You cannot remove yourself.",
  failed: "Something went wrong. Please try again.",
  load: "Could not load parents. Please reload the page.",
};

export function parentsErrorMessage(code: string | undefined): string | null {
  return code !== undefined && Object.hasOwn(PARENTS_MESSAGES, code) ? (PARENTS_MESSAGES[code] ?? null) : null;
}

const INVITE_MESSAGES: Record<string, string> = {
  family_not_empty: "You can join only while your own family has no children and no other parent.",
  no_invite: "The invite was not found or has expired.",
  failed: "Could not join the family. Please try again.",
};

export function inviteErrorMessage(code: string | undefined): string | null {
  return code !== undefined && Object.hasOwn(INVITE_MESSAGES, code) ? (INVITE_MESSAGES[code] ?? null) : null;
}
