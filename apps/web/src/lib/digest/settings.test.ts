import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { captureFamilyTimezone, loadWeeklyReportSetting, saveDigestSettings, saveWeeklyReportSetting } from "./settings";

type Row = Record<string, unknown>;

/**
 * Fake client for `families`. update(values) applies to the rows that pass the eq() filters added after it
 * (RLS stands in for the caller's family filter), and select() returns the changed rows.
 * `fail` makes the update return an error, `noRows` makes it change nothing.
 */
function fakeClient(
  rows: Row[],
  opts: { fail?: boolean; noRows?: boolean; parent?: { family_id: string } | null; parentFail?: boolean } = {},
) {
  const updates: Row[] = [];
  const updateFilters: [string, unknown][][] = [];
  const parent = opts.parent === undefined ? { family_id: "fam-1" } : opts.parent;
  const from = vi.fn((table: string) => {
    if (table === "parents") {
      return {
        select: () => ({
          maybeSingle: async () => (opts.parentFail ? { data: null, error: { message: "db error" } } : { data: parent, error: null }),
        }),
      };
    }
    expect(table).toBe("families");
    return {
      update(values: Row) {
        updates.push(values);
        const filters: [string, unknown][] = [];
        updateFilters.push(filters);
        const builder = {
          eq(col: string, value: unknown) {
            filters.push([col, value]);
            return builder;
          },
          select() {
            return builder;
          },
          then(resolve: (v: unknown) => void) {
            if (opts.fail) return resolve({ data: null, error: { message: "db error" } });
            const hit = opts.noRows ? [] : rows.filter((r) => filters.every(([c, v]) => r[c] === v));
            for (const r of hit) Object.assign(r, values);
            resolve({ data: hit.map((r) => ({ id: r.id })), error: null });
          },
        };
        return builder;
      },
    };
  });
  return { client: { from } as unknown as SupabaseClient, rows, updates, updateFilters, from };
}

const defaults = (): Row => ({ id: "fam-1", timezone: "UTC", timezone_known: false, digest_frequency: "daily", digest_hour: 8 });

describe("saveDigestSettings", () => {
  it("Valid save", async () => {
    const f = fakeClient([defaults()]);
    const result = await saveDigestSettings(f.client, { frequency: "weekly", hour: 6, timezone: "Europe/Zurich" });
    expect(result).toEqual({ ok: true });
    expect(f.updates).toEqual([
      { digest_frequency: "weekly", digest_hour: 6, timezone: "Europe/Zurich", timezone_known: true },
    ]);
  });

  it("Invalid input or failed update", async () => {
    const valid = { frequency: "daily", hour: 8, timezone: "UTC" };
    const invalid = [
      { ...valid, frequency: "monthly" },
      { ...valid, hour: 24 },
      { ...valid, hour: -1 },
      { ...valid, hour: 8.5 },
      { ...valid, hour: "8" },
      { ...valid, timezone: "Not/AZone" },
    ];
    for (const input of invalid) {
      const f = fakeClient([defaults()]);
      expect(await saveDigestSettings(f.client, input), JSON.stringify(input)).toEqual({ ok: false, error: "invalid" });
      expect(f.updates, JSON.stringify(input)).toEqual([]);
    }

    // boundaries that are valid
    for (const hour of [0, 23]) {
      const f = fakeClient([defaults()]);
      expect(await saveDigestSettings(f.client, { ...valid, hour })).toEqual({ ok: true });
    }

    const erroring = fakeClient([defaults()], { fail: true });
    expect(await saveDigestSettings(erroring.client, valid)).toEqual({ ok: false, error: "failed" });
    const noRows = fakeClient([defaults()], { noRows: true });
    expect(await saveDigestSettings(noRows.client, valid)).toEqual({ ok: false, error: "failed" });
  });
});

describe("family settings updates", () => {
  const digest = { frequency: "weekly", hour: 6, timezone: "Europe/Zurich" };

  it("Update is filtered by the caller's family", async () => {
    const f = fakeClient([defaults(), { ...defaults(), id: "fam-2" }]);
    expect(await saveDigestSettings(f.client, digest)).toEqual({ ok: true });
    expect(await saveWeeklyReportSetting(f.client, true)).toEqual({ ok: true });
    expect(f.updateFilters).toEqual([[["id", "fam-1"]], [["id", "fam-1"]]]);
    expect(f.rows[1]).toMatchObject({ digest_frequency: "daily" });
  });

  it("No family means no update", async () => {
    for (const opts of [{ parent: null }, { parentFail: true }]) {
      const f = fakeClient([defaults()], opts);
      expect(await saveDigestSettings(f.client, digest), JSON.stringify(opts)).toEqual({ ok: false, error: "failed" });
      expect(await saveWeeklyReportSetting(f.client, true), JSON.stringify(opts)).toEqual({ ok: false, error: "failed" });
      expect(f.updates, JSON.stringify(opts)).toEqual([]);
    }
  });
});

describe("captureFamilyTimezone", () => {
  it("First visit captures the timezone once", async () => {
    const fresh = fakeClient([defaults()]);
    await captureFamilyTimezone(fresh.client, "Europe/Zurich");
    expect(fresh.rows[0]).toMatchObject({ timezone: "Europe/Zurich", timezone_known: true });

    const known = fakeClient([{ ...defaults(), timezone: "Asia/Tokyo", timezone_known: true }]);
    await captureFamilyTimezone(known.client, "Europe/Zurich");
    expect(known.rows[0]).toMatchObject({ timezone: "Asia/Tokyo", timezone_known: true });
  });
});

describe("saveWeeklyReportSetting", () => {
  it("Valid save", async () => {
    const f = fakeClient([defaults()]);
    expect(await saveWeeklyReportSetting(f.client, true)).toEqual({ ok: true });
    expect(await saveWeeklyReportSetting(f.client, false)).toEqual({ ok: true });
    expect(f.updates).toEqual([{ weekly_report_enabled: true }, { weekly_report_enabled: false }]);
  });

  it("Invalid input or failed update", async () => {
    for (const value of ["true", 1, null, undefined]) {
      const f = fakeClient([defaults()]);
      expect(await saveWeeklyReportSetting(f.client, value), String(value)).toEqual({ ok: false, error: "invalid" });
      expect(f.updates, String(value)).toEqual([]);
    }
    const erroring = fakeClient([defaults()], { fail: true });
    expect(await saveWeeklyReportSetting(erroring.client, true)).toEqual({ ok: false, error: "failed" });
    const noRows = fakeClient([defaults()], { noRows: true });
    expect(await saveWeeklyReportSetting(noRows.client, true)).toEqual({ ok: false, error: "failed" });
  });
});

/** Read-only fake for `families`: records the selected columns; single-row reads get an object, others an array. */
function readClient(result: { data: Row | null; error: { message: string } | null }) {
  const selects: string[] = [];
  const from = vi.fn((table: string) => {
    expect(table).toBe("families");
    const builder = {
      select(columns: string) {
        selects.push(columns);
        return builder;
      },
      limit: () => builder,
      eq: () => builder,
      single: async () => result,
      maybeSingle: async () => result,
      then(resolve: (v: unknown) => void) {
        resolve({ data: result.data ? [result.data] : [], error: result.error });
      },
    };
    return builder;
  });
  return { client: { from } as unknown as SupabaseClient, selects };
}

describe("loadWeeklyReportSetting", () => {
  it("Settings read", async () => {
    const on = readClient({ data: { weekly_report_enabled: true }, error: null });
    expect(await loadWeeklyReportSetting(on.client)).toEqual({ ok: true, enabled: true });
    const off = readClient({ data: { weekly_report_enabled: false }, error: null });
    expect(await loadWeeklyReportSetting(off.client)).toEqual({ ok: true, enabled: false });
    // its own query: only the report column, not the digest columns
    expect(on.selects).toHaveLength(1);
    expect(on.selects[0]).toContain("weekly_report_enabled");
    expect(on.selects[0]).not.toContain("digest_");
  });

  it("Settings read failure is not shown as defaults", async () => {
    const failing = readClient({ data: null, error: { message: "db error" } });
    expect(await loadWeeklyReportSetting(failing.client)).toEqual({ ok: false });
  });
});
