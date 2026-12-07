import { beforeEach, describe, expect, it, vi } from "vitest";
import { byTable, DB_ERROR, fakeSupabase, type FakeResult } from "../../lib/testing/fake-supabase";
import { redirectOf } from "../../lib/testing/navigation";

const state = vi.hoisted(() => ({
  fake: null as unknown as ReturnType<typeof fakeSupabase>,
  revalidatePath: vi.fn(),
}));

vi.mock("next/navigation", async () => (await import("../../lib/testing/navigation")).navigation);
vi.mock("next/cache", () => ({ revalidatePath: state.revalidatePath }));
vi.mock("../../lib/supabase/server", () => ({ createClient: async () => state.fake.client }));

import { acceptInviteAction } from "./actions";

beforeEach(() => state.revalidatePath.mockReset());

describe("acceptInviteAction", () => {
  it("Join action", async () => {
    const cases: [FakeResult, string][] = [
      [{ data: "joined" }, "/dashboard"],
      [{ data: "family_not_empty" }, "/dashboard?invite_error=family_not_empty"],
      [{ data: "no_invite" }, "/dashboard?invite_error=no_invite"],
      [{ error: DB_ERROR }, "/dashboard?invite_error=failed"],
    ];
    for (const [result, url] of cases) {
      state.fake = fakeSupabase(byTable({ accept_family_invite: result }));
      expect(await redirectOf(() => acceptInviteAction())).toBe(url);
      expect(state.fake.calls.map((c) => c.table)).toEqual(["accept_family_invite"]);
    }
    expect(state.revalidatePath).toHaveBeenCalledWith("/dashboard", "layout");
  });
});
