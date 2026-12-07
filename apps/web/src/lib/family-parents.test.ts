import { describe, expect, it, vi } from "vitest";
import type { Mailer } from "./alerts/offline";
import {
  acceptInvite,
  appBaseUrl,
  cancelInvite,
  inviteErrorMessage,
  inviteMailer,
  inviteMessage,
  inviteParent,
  loadFamilyParents,
  loadPendingInvite,
  normalizeInviteEmail,
  parentsErrorMessage,
  removeParent,
} from "./family-parents";
import { byTable, DB_ERROR, fakeSupabase } from "./testing/fake-supabase";

const NOW = new Date("2026-12-07T10:00:00Z");
const ME = { id: "u-me", email: "me@example.com" };
const parentRows = [
  { user_id: "u-me", email: "me@example.com", joined_at: "2026-11-01T00:00:00Z" },
  { user_id: "u-other", email: "other@example.com", joined_at: "2026-12-01T00:00:00Z" },
];
const inviteRows = [{ id: "i1", email: "new@example.com", created_at: "2026-12-06T00:00:00Z", expires_at: "2026-12-20T00:00:00Z" }];

const mailer = (ok = true) => {
  const send = vi.fn<Mailer["send"]>().mockResolvedValue({ ok });
  return { send };
};

const familyRow = { data: { family_id: "fam-1", families: { name: "Nguyen family" } }, error: null };

describe("loadFamilyParents", () => {
  it("reads parents through family_parents and open, unexpired invites", async () => {
    const fake = fakeSupabase(byTable({ family_parents: { data: parentRows }, family_invites: { data: inviteRows } }), ME);
    const result = await loadFamilyParents(fake.client, NOW);
    expect(result).toEqual({
      ok: true,
      parents: [
        { userId: "u-me", email: "me@example.com", joinedAt: "2026-11-01T00:00:00Z", you: true },
        { userId: "u-other", email: "other@example.com", joinedAt: "2026-12-01T00:00:00Z", you: false },
      ],
      invites: [{ id: "i1", email: "new@example.com", createdAt: "2026-12-06T00:00:00Z", expiresAt: "2026-12-20T00:00:00Z" }],
    });
    expect(fake.calls.find((c) => c.table === "family_parents")?.ops).toEqual([["rpc", []]]);
    expect(fake.calls.find((c) => c.table === "family_invites")?.ops).toEqual([
      ["select", ["id, email, created_at, expires_at"]],
      ["is", ["accepted_at", null]],
      ["gt", ["expires_at", NOW.toISOString()]],
      ["order", ["created_at"]],
    ]);
  });

  it("fails closed on any read error or a missing session", async () => {
    const cases = [
      fakeSupabase(byTable({ family_parents: { error: DB_ERROR }, family_invites: { data: [] } }), ME),
      fakeSupabase(byTable({ family_parents: { data: parentRows }, family_invites: { error: DB_ERROR } }), ME),
      fakeSupabase(byTable({ family_parents: { data: null }, family_invites: { data: [] } }), ME),
      fakeSupabase(byTable({ family_parents: { data: parentRows }, family_invites: { data: [] } }), null),
    ];
    for (const fake of cases) expect(await loadFamilyParents(fake.client, NOW)).toEqual({ ok: false });
  });
});

describe("normalizeInviteEmail", () => {
  it("trims and lower-cases a valid address", () => {
    expect(normalizeInviteEmail("  Lan.Nguyen@Gmail.com ")).toBe("lan.nguyen@gmail.com");
  });

  it("rejects invalid shapes and long addresses", () => {
    for (const bad of ["", "   ", "no-at.example", "a@b", "a b@c.de", "a@@b.co", `${"x".repeat(243)}@example.com`]) {
      expect(normalizeInviteEmail(bad), bad).toBeNull();
    }
  });
});

describe("inviteParent", () => {
  it("saves the invite and sends one e-mail", async () => {
    const fake = fakeSupabase(byTable({ parents: familyRow, family_invites: { data: [{ id: "i9" }] } }), ME);
    const m = mailer();
    const result = await inviteParent(fake.client, { email: " Lan@Example.com", mailer: m, appUrl: "https://app.test" });
    expect(result).toEqual({ ok: true, mailed: true });
    expect(fake.writes()).toEqual([
      {
        table: "family_invites",
        ops: [
          ["insert", [{ family_id: "fam-1", email: "lan@example.com", invited_by: "u-me" }]],
          ["select", ["id"]],
        ],
      },
    ]);
    expect(fake.calls.find((c) => c.table === "parents")?.ops).toEqual([
      ["select", ["family_id, families(name)"]],
      ["eq", ["user_id", "u-me"]],
      ["maybeSingle", []],
    ]);
    expect(m.send).toHaveBeenCalledTimes(1);
    expect(m.send).toHaveBeenCalledWith({
      to: "lan@example.com",
      subject: "You were invited to Family Guardian",
      text: "me@example.com invited you to follow Nguyen family on Family Guardian. Sign in with Google as lan@example.com at https://app.test/login",
    });
  });

  it("keeps the invite when the mail fails or no mailer is configured", async () => {
    for (const m of [mailer(false), null]) {
      const fake = fakeSupabase(byTable({ parents: familyRow, family_invites: { data: [{ id: "i9" }] } }), ME);
      expect(await inviteParent(fake.client, { email: "lan@example.com", mailer: m, appUrl: "https://app.test" })).toEqual({
        ok: true,
        mailed: false,
      });
      expect(fake.writes().flatMap((c) => c.ops.map(([op]) => op)).filter((op) => op !== "select")).toEqual(["insert"]);
    }
  });

  it("rejects an invalid e-mail before the database", async () => {
    const fake = fakeSupabase(byTable({}), ME);
    expect(await inviteParent(fake.client, { email: "nope", mailer: null, appUrl: "https://app.test" })).toEqual({
      ok: false,
      error: "invalid-email",
    });
    expect(fake.calls).toHaveLength(0);
  });

  it("maps database errors and never mails on failure", async () => {
    const cases: [unknown, string][] = [
      [{ error: { code: "23505", message: "dup" } }, "already-invited"],
      [{ error: { code: "23514", message: "too many" } }, "too-many"],
      [{ error: DB_ERROR }, "failed"],
      [{ data: [] }, "failed"],
    ];
    for (const [insert, error] of cases) {
      const fake = fakeSupabase(byTable({ parents: familyRow, family_invites: insert as never }), ME);
      const m = mailer();
      expect(await inviteParent(fake.client, { email: "lan@example.com", mailer: m, appUrl: "https://app.test" })).toEqual({ ok: false, error });
      expect(m.send).not.toHaveBeenCalled();
    }
  });

  it("fails without a session or family", async () => {
    const noUser = fakeSupabase(byTable({ parents: familyRow }), null);
    expect(await inviteParent(noUser.client, { email: "lan@example.com", mailer: null, appUrl: "x" })).toEqual({ ok: false, error: "failed" });
    for (const parents of [{ data: null }, { error: DB_ERROR }]) {
      const fake = fakeSupabase(byTable({ parents }), ME);
      expect(await inviteParent(fake.client, { email: "lan@example.com", mailer: null, appUrl: "x" })).toEqual({ ok: false, error: "failed" });
      expect(fake.writes()).toHaveLength(0);
    }
  });

  it("names a fallback inviter and family when they are missing", () => {
    expect(inviteMessage({ inviterEmail: undefined, familyName: "", invitedEmail: "a@b.co", appUrl: "https://x.test" }).text).toBe(
      "A parent invited you to follow their family on Family Guardian. Sign in with Google as a@b.co at https://x.test/login",
    );
  });
});

describe("cancelInvite and removeParent", () => {
  it("cancels an invite of the family", async () => {
    const fake = fakeSupabase(byTable({ family_invites: { data: [{ id: "i1" }] } }), ME);
    expect(await cancelInvite(fake.client, "i1")).toEqual({ ok: true });
    expect(fake.writes()[0]?.ops).toEqual([["delete", []], ["eq", ["id", "i1"]], ["select", ["id"]]]);
    for (const res of [{ data: [] }, { error: DB_ERROR }]) {
      expect(await cancelInvite(fakeSupabase(byTable({ family_invites: res })).client, "i1")).toEqual({ ok: false, error: "failed" });
    }
  });

  it("removes another parent and maps the statuses", async () => {
    const fake = fakeSupabase(byTable({ remove_family_parent: { data: "removed" } }), ME);
    expect(await removeParent(fake.client, "u-other")).toEqual({ ok: true });
    expect(fake.calls[0]?.ops).toEqual([["rpc", [{ p_user_id: "u-other" }]]]);
    const cases: [unknown, string][] = [
      [{ data: "self" }, "self"],
      [{ data: "not_found" }, "failed"],
      [{ error: DB_ERROR }, "failed"],
    ];
    for (const [res, error] of cases) {
      expect(await removeParent(fakeSupabase(byTable({ remove_family_parent: res as never })).client, "u-x")).toEqual({ ok: false, error });
    }
  });
});

describe("pending invite and accept", () => {
  it("returns the inviting family's name, or null", async () => {
    expect(await loadPendingInvite(fakeSupabase(byTable({ pending_family_invite: { data: [{ family_name: "Nguyen family" }] } })).client)).toBe(
      "Nguyen family",
    );
    for (const res of [{ data: [] }, { data: null }, { error: DB_ERROR }]) {
      expect(await loadPendingInvite(fakeSupabase(byTable({ pending_family_invite: res })).client)).toBeNull();
    }
  });

  it("maps the accept statuses and fails closed", async () => {
    const cases: [unknown, string][] = [
      [{ data: "joined" }, "joined"],
      [{ data: "family_not_empty" }, "family_not_empty"],
      [{ data: "no_invite" }, "no_invite"],
      [{ data: "something" }, "failed"],
      [{ error: DB_ERROR }, "failed"],
    ];
    for (const [res, status] of cases) {
      const fake = fakeSupabase(byTable({ accept_family_invite: res as never }));
      expect(await acceptInvite(fake.client)).toBe(status);
      expect(fake.calls[0]?.ops).toEqual([["rpc", []]]);
    }
  });
});

describe("mail configuration and messages", () => {
  it("builds a mailer only with a key and sender, and an app URL with a fallback", () => {
    expect(inviteMailer({ RESEND_API_KEY: "k", ALERT_FROM_EMAIL: "from@x.test" })).not.toBeNull();
    expect(inviteMailer({ RESEND_API_KEY: "k" })).toBeNull();
    expect(inviteMailer({ ALERT_FROM_EMAIL: "from@x.test" })).toBeNull();
    expect(appBaseUrl({ APP_URL: "https://app.test//" })).toBe("https://app.test");
    expect(appBaseUrl({})).toBe("https://family-guardian.co");
  });

  it("gives readable messages and nothing for unknown codes", () => {
    for (const code of ["invalid-email", "already-invited", "too-many", "self", "failed", "load"]) {
      expect(parentsErrorMessage(code), code).toMatch(/\w/);
    }
    expect(parentsErrorMessage("toString")).toBeNull();
    expect(parentsErrorMessage(undefined)).toBeNull();
    for (const code of ["family_not_empty", "no_invite", "failed"]) expect(inviteErrorMessage(code), code).toMatch(/\w/);
    expect(inviteErrorMessage("other")).toBeNull();
  });
});
