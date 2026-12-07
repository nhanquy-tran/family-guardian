import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { anonymous, byTable, DB_ERROR, fakeSupabase } from "../../../lib/testing/fake-supabase";
import { form, redirectOf } from "../../../lib/testing/navigation";

const state = vi.hoisted(() => ({
  fake: null as unknown as ReturnType<typeof fakeSupabase>,
  revalidatePath: vi.fn(),
  send: vi.fn(),
}));

vi.mock("next/navigation", async () => (await import("../../../lib/testing/navigation")).navigation);
vi.mock("next/cache", () => ({ revalidatePath: state.revalidatePath }));
vi.mock("../../../lib/supabase/server", () => ({ createClient: async () => state.fake.client }));
// Never reach Resend from a test.
vi.mock("../../../lib/alerts/resend", () => ({ createResendMailer: () => ({ send: state.send }) }));

import {
  cancelInviteAction,
  captureTimezoneAction,
  inviteParentAction,
  removeParentAction,
  saveDigestSettingsAction,
  saveWeeklyReportAction,
} from "./actions";

const PATH = "/dashboard/settings";
const matched = { data: [{ id: "fam-1" }], error: null };
const digest = (overrides: Record<string, string> = {}) =>
  form({ frequency: "weekly", hour: "7", timezone: "Europe/Zurich", ...overrides });

beforeEach(() => {
  state.revalidatePath.mockReset();
  // The family read answers one row (maybeSingle); the update answers the changed rows.
  state.fake = fakeSupabase((call) =>
    call.table === "families" && call.ops.some(([m]) => m === "maybeSingle") ? { data: { id: "fam-1" }, error: null } : matched,
  );
});

describe("saveDigestSettingsAction", () => {
  it("updates the caller's family row, scoped by RLS", async () => {
    expect(await redirectOf(() => saveDigestSettingsAction(digest()))).toBe(`${PATH}?saved=1`);
    expect(state.fake.writes()).toEqual([
      {
        table: "families",
        ops: [
          ["update", [{ digest_frequency: "weekly", digest_hour: 7, timezone: "Europe/Zurich", timezone_known: true }]],
          ["eq", ["id", "fam-1"]],
          ["select", ["id"]],
        ],
      },
    ]);
    expect(state.revalidatePath).toHaveBeenCalledWith(PATH);
  });

  it("rejects each invalid field before the database", async () => {
    const invalid = [
      digest({ frequency: "monthly" }),
      digest({ hour: "" }),
      digest({ hour: "7.5" }),
      digest({ hour: "-1" }),
      digest({ hour: "24" }),
      digest({ timezone: "" }),
      digest({ timezone: "Mars/Olympus" }),
      form({}),
    ];
    for (const data of invalid) {
      expect(await redirectOf(() => saveDigestSettingsAction(data))).toBe(`${PATH}?error=invalid`);
    }
    expect(state.fake.calls).toHaveLength(0);
  });

  it("surfaces a database error", async () => {
    state.fake = fakeSupabase(byTable({ families: { data: null, error: DB_ERROR } }));
    expect(await redirectOf(() => saveDigestSettingsAction(digest()))).toBe(`${PATH}?error=failed`);
  });

  it("without a session no family matches", async () => {
    state.fake = fakeSupabase(anonymous, null);
    expect(await redirectOf(() => saveDigestSettingsAction(digest()))).toBe(`${PATH}?error=failed`);
  });
});

describe("saveWeeklyReportAction", () => {
  it("saves the checkbox state on the caller's family", async () => {
    expect(await redirectOf(() => saveWeeklyReportAction(form({ weekly_report: "on" })))).toBe(`${PATH}?saved=1`);
    expect(await redirectOf(() => saveWeeklyReportAction(form({})))).toBe(`${PATH}?saved=1`);
    expect(state.fake.writes().map((c) => c.ops)).toEqual([
      [["update", [{ weekly_report_enabled: true }]], ["eq", ["id", "fam-1"]], ["select", ["id"]]],
      [["update", [{ weekly_report_enabled: false }]], ["eq", ["id", "fam-1"]], ["select", ["id"]]],
    ]);
  });

  it("surfaces a database error", async () => {
    state.fake = fakeSupabase(byTable({ families: { data: null, error: DB_ERROR } }));
    expect(await redirectOf(() => saveWeeklyReportAction(form({ weekly_report: "on" })))).toBe(`${PATH}?error=failed`);
  });

  it("without a session no family matches", async () => {
    state.fake = fakeSupabase(anonymous, null);
    expect(await redirectOf(() => saveWeeklyReportAction(form({ weekly_report: "on" })))).toBe(`${PATH}?error=failed`);
  });
});

describe("captureTimezoneAction", () => {
  it("stores a valid timezone only while the family's is unknown", async () => {
    await captureTimezoneAction("Asia/Ho_Chi_Minh");
    expect(state.fake.writes()).toEqual([
      {
        table: "families",
        ops: [["update", [{ timezone: "Asia/Ho_Chi_Minh", timezone_known: true }]], ["eq", ["timezone_known", false]]],
      },
    ]);
  });

  it("ignores an invalid timezone", async () => {
    await captureTimezoneAction("Not/AZone");
    await captureTimezoneAction("");
    expect(state.fake.calls).toHaveLength(0);
  });
});

describe("parents actions", () => {
  const family = { data: { family_id: "fam-1", families: { name: "Nguyen family" } }, error: null };

  beforeEach(() => {
    state.send.mockReset();
    state.send.mockResolvedValue({ ok: true });
    vi.stubEnv("RESEND_API_KEY", "test-key");
    vi.stubEnv("ALERT_FROM_EMAIL", "from@example.com");
    vi.stubEnv("APP_URL", "https://app.test");
  });

  afterEach(() => vi.unstubAllEnvs());

  it("saves an invite and sends the e-mail", async () => {
    state.fake = fakeSupabase(byTable({ parents: family, family_invites: { data: [{ id: "i1" }] } }), { id: "u-me", email: "me@example.com" });
    expect(await redirectOf(() => inviteParentAction(form({ email: "Lan@Example.com" })))).toBe(`${PATH}?invited=1`);
    expect(state.send).toHaveBeenCalledTimes(1);
    expect(state.send.mock.calls[0]?.[0]).toMatchObject({ to: "lan@example.com" });
    expect(state.revalidatePath).toHaveBeenCalledWith(PATH);
  });

  it("Mail fails", async () => {
    state.send.mockResolvedValue({ ok: false });
    state.fake = fakeSupabase(byTable({ parents: family, family_invites: { data: [{ id: "i1" }] } }), { id: "u-me" });
    expect(await redirectOf(() => inviteParentAction(form({ email: "lan@example.com" })))).toBe(`${PATH}?invited=nomail`);
    vi.stubEnv("RESEND_API_KEY", "");
    state.send.mockClear();
    expect(await redirectOf(() => inviteParentAction(form({ email: "lan@example.com" })))).toBe(`${PATH}?invited=nomail`);
    expect(state.send).not.toHaveBeenCalled();
    expect(state.fake.writes().flatMap((c) => c.ops.map(([op]) => op)).filter((op) => op !== "select")).toEqual(["insert", "insert"]);
  });

  it("reports invite errors", async () => {
    expect(await redirectOf(() => inviteParentAction(form({ email: "nope" })))).toBe(`${PATH}?parents_error=invalid-email`);
    expect(await redirectOf(() => inviteParentAction(form({})))).toBe(`${PATH}?parents_error=invalid-email`);
    state.fake = fakeSupabase(byTable({ parents: family, family_invites: { error: { code: "23505", message: "dup" } } }));
    expect(await redirectOf(() => inviteParentAction(form({ email: "lan@example.com" })))).toBe(`${PATH}?parents_error=already-invited`);
    expect(state.send).not.toHaveBeenCalled();
  });

  it("cancels an invite", async () => {
    state.fake = fakeSupabase(byTable({ family_invites: { data: [{ id: "i1" }] } }));
    expect(await redirectOf(() => cancelInviteAction(form({ inviteId: "i1" })))).toBe(PATH);
    state.fake = fakeSupabase(byTable({ family_invites: { data: [] } }));
    expect(await redirectOf(() => cancelInviteAction(form({ inviteId: "i1" })))).toBe(`${PATH}?parents_error=failed`);
  });

  it("removes a parent", async () => {
    state.fake = fakeSupabase(byTable({ remove_family_parent: { data: "removed" } }));
    expect(await redirectOf(() => removeParentAction(form({ userId: "u-other" })))).toBe(PATH);
    expect(state.fake.calls[0]?.ops).toEqual([["rpc", [{ p_user_id: "u-other" }]]]);
    state.fake = fakeSupabase(byTable({ remove_family_parent: { data: "self" } }));
    expect(await redirectOf(() => removeParentAction(form({ userId: "user-1" })))).toBe(`${PATH}?parents_error=self`);
    state.fake = fakeSupabase(byTable({ remove_family_parent: { error: DB_ERROR } }));
    expect(await redirectOf(() => removeParentAction(form({ userId: "u-other" })))).toBe(`${PATH}?parents_error=failed`);
  });
});
