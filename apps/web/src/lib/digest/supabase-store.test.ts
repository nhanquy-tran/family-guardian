import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { byTable, DB_ERROR, type FakeError, type FakeResult, fakeSupabase, type Resolver } from "../testing/fake-supabase";
import { createDigestSource, createDigestStore, createReportStore, createWeeklyTotals } from "./supabase-store";

type Row = Record<string, unknown>;
type Filter = (row: Row) => boolean;

// In-memory client: honours in/eq/gte/lt like PostgREST, so the store must ask for the period itself.
function fakeClient(tables: Record<string, Row[]>, failTable?: string) {
  return {
    from(table: string) {
      const filters: Filter[] = [];
      const builder: Record<string, unknown> = {};
      const chain = () => builder;
      const time = (v: unknown) => Date.parse(String(v));
      builder.select = chain;
      builder.order = chain;
      builder.eq = (col: string, v: unknown) => (filters.push((r) => r[col] === v), builder);
      builder.in = (col: string, vs: unknown[]) => (filters.push((r) => vs.includes(r[col])), builder);
      builder.gte = (col: string, v: unknown) => (filters.push((r) => time(r[col]) >= time(v)), builder);
      builder.lt = (col: string, v: unknown) => (filters.push((r) => time(r[col]) < time(v)), builder);
      builder.then = (resolve: (v: unknown) => void) =>
        resolve(
          table === failTable
            ? { data: null, error: { message: "boom" } }
            : { data: (tables[table] ?? []).filter((r) => filters.every((f) => f(r))), error: null },
        );
      return builder;
    },
  } as unknown as SupabaseClient;
}

const devices = [
  { id: "d1", child_id: "c-mia", browser: "firefox", os: "Windows" },
  { id: "d2", child_id: "c-mia", browser: "chrome", os: "Windows" },
  { id: "d3", child_id: "c-leo", browser: "edge", os: "Windows" },
];
const START = "2026-11-17T00:00:00.000Z";
const END = "2026-11-18T00:00:00.000Z";

describe("createDigestSource site access", () => {
  it("Store reads the family's incidents in the period", async () => {
    const incidents = [
      { device_id: "d1", started_at: "2026-11-16T23:00:00.000Z", resolved_at: "2026-11-16T23:30:00.000Z" }, // before
      { device_id: "d2", started_at: "2026-11-17T13:00:00.000Z", resolved_at: null }, // inside
      { device_id: "d3", started_at: "2026-11-18T01:00:00.000Z", resolved_at: null }, // after
    ];
    const source = createDigestSource(fakeClient({ devices, site_access_incidents: incidents }));
    const found = await source.listSiteAccessIncidents(["c-mia", "c-leo"], START, END);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ childId: "c-mia", os: "Windows", startedAt: "2026-11-17T13:00:00.000Z", resolvedAt: null });
    expect(found[0]!.browser).toMatch(/chrome/i);

    const broken = createDigestSource(fakeClient({ devices, site_access_incidents: incidents }, "site_access_incidents"));
    await expect(broken.listSiteAccessIncidents(["c-mia"], START, END)).rejects.toBeDefined();
  });
});

type User = { email?: string | null } | null;

// The recording fake plus the two non-table entry points the store uses: rpc() and auth.admin.getUserById().
function recordingClient(
  resolve: Resolver,
  extras: { rpc?: () => FakeResult; users?: Record<string, { user: User; error?: FakeError | null }> } = {},
) {
  const fake = fakeSupabase(resolve);
  const rpcCalls: [string, unknown][] = [];
  const userLookups: string[] = [];
  const client = {
    from: fake.client.from.bind(fake.client),
    rpc: async (name: string, args: unknown) => {
      rpcCalls.push([name, args]);
      return extras.rpc ? extras.rpc() : { data: null, error: null };
    },
    auth: {
      admin: {
        getUserById: async (id: string) => {
          userLookups.push(id);
          const found = extras.users?.[id] ?? { user: null };
          return { data: { user: found.user }, error: found.error ?? null };
        },
      },
    },
  } as unknown as SupabaseClient;
  return { client, calls: fake.calls, rpcCalls, userLookups };
}

const throwing: Resolver = () => {
  throw new Error("network down");
};

const FAMILY_COLUMNS = "id, digest_frequency, digest_hour, timezone, created_at";
const familyRow = { id: "fam-1", digest_frequency: "weekly", digest_hour: 7, timezone: "Europe/Zurich", created_at: "2026-11-01T00:00:00Z" };
const family = { id: "fam-1", frequency: "weekly", hour: 7, timezone: "Europe/Zurich", createdAt: "2026-11-01T00:00:00Z" };

async function expectSafeFailure(run: () => Promise<unknown>, what: string) {
  const error = await run().then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(Error);
  expect((error as Error).message).toBe(`${what} failed`);
  expect((error as Error).message).not.toContain(DB_ERROR.message);
}

describe("createDigestStore.listFamilies", () => {
  it("reads every family's digest settings and maps them", async () => {
    const fake = recordingClient(byTable({ families: { data: [familyRow], error: null } }));
    expect(await createDigestStore(fake.client).listFamilies()).toEqual([family]);
    expect(fake.calls).toEqual([{ table: "families", ops: [["select", [FAMILY_COLUMNS]]] }]);
  });

  it("fails without detail on an error or missing data", async () => {
    for (const result of [{ data: null, error: DB_ERROR }, { data: [familyRow], error: DB_ERROR }, { data: null, error: null }]) {
      const store = createDigestStore(recordingClient(byTable({ families: result })).client);
      await expectSafeFailure(() => store.listFamilies(), "list families");
    }
    await expect(createDigestStore(recordingClient(throwing).client).listFamilies()).rejects.toThrow("network down");
  });
});

describe("createDigestStore.claimDigest", () => {
  it("upserts the claim key, ignoring duplicates, and returns true for a new row", async () => {
    const fake = recordingClient(byTable({ digest_runs: { data: [{ family_id: "fam-1" }], error: null } }));
    expect(await createDigestStore(fake.client).claimDigest("fam-1", "daily", "2026-11-17")).toBe(true);
    expect(fake.calls).toEqual([
      {
        table: "digest_runs",
        ops: [
          [
            "upsert",
            [
              { family_id: "fam-1", frequency: "daily", period_start: "2026-11-17" },
              { onConflict: "family_id,frequency,period_start", ignoreDuplicates: true },
            ],
          ],
          ["select", ["family_id"]],
        ],
      },
    ]);
  });

  it("returns false when the claim already exists", async () => {
    for (const data of [[], null]) {
      const store = createDigestStore(recordingClient(byTable({ digest_runs: { data, error: null } })).client);
      expect(await store.claimDigest("fam-1", "daily", "2026-11-17")).toBe(false);
    }
  });

  it("fails closed on an error so no digest is sent unclaimed", async () => {
    const store = createDigestStore(recordingClient(byTable({ digest_runs: { data: null, error: DB_ERROR } })).client);
    await expectSafeFailure(() => store.claimDigest("fam-1", "daily", "2026-11-17"), "digest claim");
    await expect(createDigestStore(recordingClient(throwing).client).claimDigest("fam-1", "daily", "2026-11-17")).rejects.toThrow();
  });
});

describe("createDigestStore.releaseDigest", () => {
  it("deletes exactly the claimed key", async () => {
    const fake = recordingClient(byTable({ digest_runs: { data: null, error: null } }));
    await createDigestStore(fake.client).releaseDigest("fam-1", "weekly", "2026-11-09");
    expect(fake.calls).toEqual([
      {
        table: "digest_runs",
        ops: [
          ["delete", []],
          ["eq", ["family_id", "fam-1"]],
          ["eq", ["frequency", "weekly"]],
          ["eq", ["period_start", "2026-11-09"]],
        ],
      },
    ]);
  });

  it("fails without detail on an error", async () => {
    const store = createDigestStore(recordingClient(byTable({ digest_runs: { data: null, error: DB_ERROR } })).client);
    await expectSafeFailure(() => store.releaseDigest("fam-1", "weekly", "2026-11-09"), "digest release");
  });
});

describe("createDigestStore.listParentEmails", () => {
  it("looks up each parent of the family and keeps only known e-mails", async () => {
    const fake = recordingClient(
      byTable({ parents: { data: [{ user_id: "u-a" }, { user_id: "u-none" }, { user_id: "u-gone" }, { user_id: "u-b" }], error: null } }),
      {
        users: {
          "u-a": { user: { email: "a@x.test" } },
          "u-none": { user: { email: null } },
          "u-gone": { user: null },
          "u-b": { user: { email: "b@x.test" } },
        },
      },
    );
    expect(await createDigestStore(fake.client).listParentEmails("fam-1")).toEqual(["a@x.test", "b@x.test"]);
    expect(fake.calls).toEqual([{ table: "parents", ops: [["select", ["user_id"]], ["eq", ["family_id", "fam-1"]]] }]);
    expect(fake.userLookups).toEqual(["u-a", "u-none", "u-gone", "u-b"]);
  });

  it("returns no recipients for a family without parents", async () => {
    const fake = recordingClient(byTable({ parents: { data: [], error: null } }));
    expect(await createDigestStore(fake.client).listParentEmails("fam-1")).toEqual([]);
    expect(fake.userLookups).toEqual([]);
  });

  it("fails without detail when the parents or a user lookup fail", async () => {
    for (const result of [{ data: null, error: DB_ERROR }, { data: null, error: null }]) {
      const store = createDigestStore(recordingClient(byTable({ parents: result })).client);
      await expectSafeFailure(() => store.listParentEmails("fam-1"), "list parents");
    }
    const lookupFails = recordingClient(byTable({ parents: { data: [{ user_id: "u-a" }], error: null } }), {
      users: { "u-a": { user: null, error: DB_ERROR } },
    });
    await expectSafeFailure(() => createDigestStore(lookupFails.client).listParentEmails("fam-1"), "get parent");
  });
});

describe("createReportStore", () => {
  it("lists only opted-in families and maps them", async () => {
    const fake = recordingClient(byTable({ families: { data: [familyRow], error: null } }));
    expect(await createReportStore(fake.client).listReportFamilies()).toEqual([family]);
    expect(fake.calls).toEqual([
      { table: "families", ops: [["select", [FAMILY_COLUMNS]], ["eq", ["weekly_report_enabled", true]]] },
    ]);
  });

  it("fails without detail when the listing fails", async () => {
    for (const result of [{ data: null, error: DB_ERROR }, { data: null, error: null }]) {
      const store = createReportStore(recordingClient(byTable({ families: result })).client);
      await expectSafeFailure(() => store.listReportFamilies(), "list report families");
    }
  });

  it("Claim key does not collide with the digest", async () => {
    const fake = recordingClient(
      byTable({ digest_runs: { data: [{ family_id: "fam-1" }], error: null }, parents: { data: [], error: null } }),
    );
    const store = createReportStore(fake.client);
    expect(await store.claimDigest("fam-1", "weekly_report", "2026-11-09")).toBe(true);
    await store.releaseDigest("fam-1", "weekly_report", "2026-11-09");
    expect(await store.listParentEmails("fam-1")).toEqual([]);
    expect(fake.calls[0]!.ops[0]).toEqual([
      "upsert",
      [
        { family_id: "fam-1", frequency: "weekly_report", period_start: "2026-11-09" },
        { onConflict: "family_id,frequency,period_start", ignoreDuplicates: true },
      ],
    ]);
    expect(fake.calls[1]!.ops).toContainEqual(["eq", ["frequency", "weekly_report"]]);
    expect(fake.calls[2]!.table).toBe("parents");
  });
});

describe("createWeeklyTotals", () => {
  it("Totals per child in the period", async () => {
    const fake = recordingClient(byTable({}), {
      rpc: () => ({ data: [{ child_id: "c-mia", seconds: "90" }, { child_id: "c-leo", seconds: 0 }], error: null }),
    });
    const totals = await createWeeklyTotals(fake.client)(["c-mia", "c-leo"], "2026-11-09T00:00:00Z", "2026-11-16T00:00:00Z");
    expect(totals).toEqual({ "c-mia": 90, "c-leo": 0 });
    expect(fake.rpcCalls).toEqual([
      ["usage_total_seconds", { p_child_ids: ["c-mia", "c-leo"], p_start: "2026-11-09T00:00:00Z", p_end: "2026-11-16T00:00:00Z" }],
    ]);
    expect(fake.calls).toEqual([]);
  });

  it("returns no totals when no child has usage", async () => {
    const fake = recordingClient(byTable({}), { rpc: () => ({ data: [], error: null }) });
    expect(await createWeeklyTotals(fake.client)(["c-mia"], "2026-11-09T00:00:00Z", "2026-11-16T00:00:00Z")).toEqual({});
  });

  it("fails without detail on an error or missing data", async () => {
    for (const result of [{ data: null, error: DB_ERROR }, { data: null, error: null }]) {
      const totals = createWeeklyTotals(recordingClient(byTable({}), { rpc: () => result }).client);
      await expectSafeFailure(() => totals(["c-mia"], "2026-11-09T00:00:00Z", "2026-11-16T00:00:00Z"), "usage totals");
    }
  });
});

describe("createDigestSource.listChildren", () => {
  it("reads the family's children in creation order and defaults missing homework settings", async () => {
    const fake = recordingClient(
      byTable({
        children: {
          data: [
            { id: "c-mia", name: "Mia", homework_categories: ["education"], homework_domains: ["khanacademy.org"] },
            { id: "c-leo", name: "Leo", homework_categories: null, homework_domains: null },
          ],
          error: null,
        },
      }),
    );
    expect(await createDigestSource(fake.client).listChildren("fam-1")).toEqual([
      { id: "c-mia", name: "Mia", homeworkCategories: ["education"], homeworkDomains: ["khanacademy.org"] },
      { id: "c-leo", name: "Leo", homeworkCategories: [], homeworkDomains: [] },
    ]);
    expect(fake.calls).toEqual([
      {
        table: "children",
        ops: [["select", ["id, name, homework_categories, homework_domains"]], ["eq", ["family_id", "fam-1"]], ["order", ["created_at"]]],
      },
    ]);
  });

  it("fails without detail on an error or missing data", async () => {
    for (const result of [{ data: null, error: DB_ERROR }, { data: null, error: null }]) {
      const source = createDigestSource(recordingClient(byTable({ children: result })).client);
      await expectSafeFailure(() => source.listChildren("fam-1"), "list children");
    }
  });
});

const DEVICE_ROWS = [
  { id: "d1", child_id: "c-mia", browser: "firefox", os: "Windows" },
  { id: "d2", child_id: "c-leo", browser: "something-new", os: "Windows" },
];
const DEVICE_QUERY = { table: "devices", ops: [["select", ["id, child_id, browser, os"]], ["in", ["child_id", ["c-mia", "c-leo"]]]] };

describe("createDigestSource.listIncidents", () => {
  it("Only the family's data", async () => {
    const fake = recordingClient(
      byTable({
        devices: { data: DEVICE_ROWS, error: null },
        alerts: {
          data: [
            { device_id: "d1", incident_last_seen_at: "2026-11-17T11:40:00Z", resolved_at: "2026-11-17T12:10:00Z" },
            { device_id: "d-unknown", incident_last_seen_at: "2026-11-17T12:00:00Z", resolved_at: null },
            { device_id: "d2", incident_last_seen_at: "2026-11-17T13:00:00Z", resolved_at: null },
          ],
          error: null,
        },
      }),
    );
    const found = await createDigestSource(fake.client).listIncidents(["c-mia", "c-leo"], START, END);
    expect(found).toEqual([
      { childId: "c-mia", browser: "Firefox", os: "Windows", startedAt: "2026-11-17T11:40:00Z", resolvedAt: "2026-11-17T12:10:00Z" },
      { childId: "c-leo", browser: "Other browser", os: "Windows", startedAt: "2026-11-17T13:00:00Z", resolvedAt: null },
    ]);
    expect(fake.calls).toEqual([
      DEVICE_QUERY,
      {
        table: "alerts",
        ops: [
          ["select", ["device_id, incident_last_seen_at, resolved_at"]],
          ["eq", ["kind", "offline"]],
          ["in", ["device_id", ["d1", "d2"]]],
          ["gte", ["incident_last_seen_at", START]],
          ["lt", ["incident_last_seen_at", END]],
          ["order", ["incident_last_seen_at"]],
        ],
      },
    ]);
  });

  it("queries nothing without children and skips alerts without devices", async () => {
    const none = recordingClient(byTable({}));
    expect(await createDigestSource(none.client).listIncidents([], START, END)).toEqual([]);
    expect(none.calls).toEqual([]);

    const noDevices = recordingClient(byTable({ devices: { data: [], error: null } }));
    expect(await createDigestSource(noDevices.client).listIncidents(["c-mia", "c-leo"], START, END)).toEqual([]);
    expect(noDevices.calls).toEqual([DEVICE_QUERY]);
  });

  it("fails without detail when devices or alerts fail", async () => {
    for (const result of [{ data: null, error: DB_ERROR }, { data: null, error: null }]) {
      const devicesFail = createDigestSource(recordingClient(byTable({ devices: result })).client);
      await expectSafeFailure(() => devicesFail.listIncidents(["c-mia"], START, END), "list devices");
      const alertsFail = createDigestSource(recordingClient(byTable({ devices: { data: DEVICE_ROWS, error: null }, alerts: result })).client);
      await expectSafeFailure(() => alertsFail.listIncidents(["c-mia"], START, END), "list alerts");
    }
  });
});

describe("createDigestSource.listSiteAccessIncidents", () => {
  it("filters by the family's devices and the period, and skips unknown devices", async () => {
    const fake = recordingClient(
      byTable({
        devices: { data: DEVICE_ROWS, error: null },
        site_access_incidents: {
          data: [
            { device_id: "d-unknown", started_at: "2026-11-17T12:00:00Z", resolved_at: null },
            { device_id: "d1", started_at: "2026-11-17T13:00:00Z", resolved_at: "2026-11-17T13:30:00Z" },
          ],
          error: null,
        },
      }),
    );
    expect(await createDigestSource(fake.client).listSiteAccessIncidents(["c-mia", "c-leo"], START, END)).toEqual([
      { childId: "c-mia", browser: "Firefox", os: "Windows", startedAt: "2026-11-17T13:00:00Z", resolvedAt: "2026-11-17T13:30:00Z" },
    ]);
    expect(fake.calls).toEqual([
      DEVICE_QUERY,
      {
        table: "site_access_incidents",
        ops: [
          ["select", ["device_id, started_at, resolved_at"]],
          ["in", ["device_id", ["d1", "d2"]]],
          ["gte", ["started_at", START]],
          ["lt", ["started_at", END]],
          ["order", ["started_at"]],
        ],
      },
    ]);
  });

  it("queries nothing without children and skips incidents without devices", async () => {
    const none = recordingClient(byTable({}));
    expect(await createDigestSource(none.client).listSiteAccessIncidents([], START, END)).toEqual([]);
    expect(none.calls).toEqual([]);

    const noDevices = recordingClient(byTable({ devices: { data: [], error: null } }));
    expect(await createDigestSource(noDevices.client).listSiteAccessIncidents(["c-mia", "c-leo"], START, END)).toEqual([]);
    expect(noDevices.calls).toEqual([DEVICE_QUERY]);
  });

  it("fails without detail when devices or incidents fail", async () => {
    const devicesFail = createDigestSource(recordingClient(byTable({ devices: { data: null, error: DB_ERROR } })).client);
    await expectSafeFailure(() => devicesFail.listSiteAccessIncidents(["c-mia"], START, END), "list devices");
    const rowsFail = createDigestSource(
      recordingClient(byTable({ devices: { data: DEVICE_ROWS, error: null }, site_access_incidents: { data: null, error: null } })).client,
    );
    await expectSafeFailure(() => rowsFail.listSiteAccessIncidents(["c-mia"], START, END), "list site access incidents");
  });
});

describe("createDigestSource.readUsage", () => {
  const usagePage = (from: number, to: number) => ({
    table: "usage_minutes",
    ops: [
      ["select", ["minute_utc, domain, seconds"]],
      ["in", ["device_id", ["d1", "d2"]]],
      ["gte", ["minute_utc", START]],
      ["lt", ["minute_utc", END]],
      ["order", ["minute_utc"]],
      ["order", ["domain"]],
      ["order", ["device_id"]],
      ["range", [from, to]],
    ],
  });

  it("reads one stable, bounded page of the child's usage and caches the device ids", async () => {
    const fake = recordingClient(
      byTable({
        devices: { data: [{ id: "d1" }, { id: "d2" }], error: null },
        usage_minutes: { data: [{ minute_utc: "2026-11-17T10:00:00Z", domain: "example.com", seconds: 42 }], error: null },
      }),
    );
    const source = createDigestSource(fake.client);
    expect(await source.readUsage("c-mia", START, END, 0, 999)).toEqual([
      { minuteUtc: "2026-11-17T10:00:00Z", domain: "example.com", seconds: 42 },
    ]);
    await source.readUsage("c-mia", START, END, 1000, 1999);
    expect(fake.calls).toEqual([
      { table: "devices", ops: [["select", ["id"]], ["eq", ["child_id", "c-mia"]]] },
      usagePage(0, 999),
      usagePage(1000, 1999),
    ]);
  });

  it("reads no usage for a child without devices", async () => {
    const fake = recordingClient(byTable({ devices: { data: [], error: null } }));
    expect(await createDigestSource(fake.client).readUsage("c-mia", START, END, 0, 999)).toEqual([]);
    expect(fake.calls.map((c) => c.table)).toEqual(["devices"]);
  });

  it("Usage read fails or is too large", async () => {
    for (const result of [{ data: null, error: DB_ERROR }, { data: null, error: null }]) {
      const devicesFail = createDigestSource(recordingClient(byTable({ devices: result })).client);
      await expectSafeFailure(() => devicesFail.readUsage("c-mia", START, END, 0, 999), "list devices");
      const usageFail = createDigestSource(
        recordingClient(byTable({ devices: { data: [{ id: "d1" }], error: null }, usage_minutes: result })).client,
      );
      await expectSafeFailure(() => usageFail.readUsage("c-mia", START, END, 0, 999), "read usage");
    }
  });

  it("does not cache a failed device lookup", async () => {
    const fake = recordingClient(
      byTable({
        devices: [{ data: null, error: DB_ERROR }, { data: [{ id: "d1" }], error: null }],
        usage_minutes: { data: [], error: null },
      }),
    );
    const source = createDigestSource(fake.client);
    await expect(source.readUsage("c-mia", START, END, 0, 999)).rejects.toThrow("list devices failed");
    expect(await source.readUsage("c-mia", START, END, 0, 999)).toEqual([]);
    expect(fake.calls.map((c) => c.table)).toEqual(["devices", "devices", "usage_minutes"]);
  });
});
