import { describe, expect, it, vi } from "vitest";
import {
  categoryKeys,
  createFamilyCategory,
  deleteFamilyCategory,
  listFamilyCategories,
  mergeOverrideRows,
  renameFamilyCategory,
} from "./family-categories";

type Client = Parameters<typeof createFamilyCategory>[0];
type Result = { data?: unknown; error: unknown };
type Call = { table: string; ops: [string, unknown[]][] };

const VIDEOS = "0b6e3c4e-1f0a-4c55-9d1a-2f3b4c5d6e7f";
const READING = "7d1c2b3a-4e5f-4a6b-8c7d-9e0f1a2b3c4d";

function fakeClient(results: { parents?: Result; write?: Result; select?: Result } = {}) {
  const calls: Call[] = [];
  const from = vi.fn((table: string) => {
    const call: Call = { table, ops: [] };
    calls.push(call);
    const has = (m: string) => call.ops.some(([op]) => op === m);
    const result = (): Result => {
      if (table === "parents") return results.parents ?? { data: { family_id: "fam-1" }, error: null };
      if (has("insert") || has("update") || has("delete")) return results.write ?? { data: [{ id: VIDEOS }], error: null };
      return results.select ?? { data: [], error: null };
    };
    const chain: Record<string, unknown> = {
      then: (resolve: (v: Result) => unknown, reject?: (e: unknown) => unknown) => Promise.resolve(result()).then(resolve, reject),
      maybeSingle: () => Promise.resolve(result()),
    };
    for (const m of ["select", "insert", "update", "delete", "eq", "order", "limit"]) {
      chain[m] = (...args: unknown[]) => {
        call.ops.push([m, args]);
        return chain;
      };
    }
    return chain;
  });
  const writes = () => calls.filter((c) => c.table === "family_categories" && c.ops.some(([m]) => ["insert", "update", "delete"].includes(m)));
  return { client: { from } as unknown as Client, calls, writes };
}

describe("family categories data access", () => {
  it("Create trims the name and writes it for the parent's family", async () => {
    const f = fakeClient();
    expect(await createFamilyCategory(f.client, "  School   videos ")).toEqual({ ok: true });
    const insert = f.writes()[0]?.ops.find(([m]) => m === "insert");
    expect(insert?.[1][0]).toEqual({ family_id: "fam-1", name: "School videos" });
  });

  it("Invalid or built-in names are not written", async () => {
    const f = fakeClient();
    expect(await createFamilyCategory(f.client, "   ")).toEqual({ ok: false, error: "invalid_name" });
    expect(await createFamilyCategory(f.client, "x".repeat(41))).toEqual({ ok: false, error: "invalid_name" });
    expect(await createFamilyCategory(f.client, "Games")).toEqual({ ok: false, error: "duplicate" });
    expect(f.writes()).toHaveLength(0);
  });

  it("Duplicate, too many and other store errors are mapped without detail", async () => {
    for (const [code, error] of [
      ["23505", "duplicate"],
      ["23514", "too_many"],
      ["XX000", "failed"],
    ] as const) {
      const f = fakeClient({ write: { data: null, error: { code, message: "secret" } } });
      const result = await createFamilyCategory(f.client, "Reading");
      expect(result).toEqual({ ok: false, error });
      expect(JSON.stringify(result)).not.toContain("secret");
    }
    const noFamily = fakeClient({ parents: { data: null, error: null } });
    expect(await createFamilyCategory(noFamily.client, "Reading")).toEqual({ ok: false, error: "failed" });
    expect(noFamily.writes()).toHaveLength(0);
  });

  it("Rename updates one category by id", async () => {
    const f = fakeClient();
    expect(await renameFamilyCategory(f.client, VIDEOS, " Videos ")).toEqual({ ok: true });
    const ops = f.writes()[0]?.ops ?? [];
    expect(ops.find(([m]) => m === "update")?.[1][0]).toEqual({ name: "Videos" });
    expect(ops.find(([m]) => m === "eq")?.[1]).toEqual(["id", VIDEOS]);
    const missing = fakeClient({ write: { data: [], error: null } });
    expect(await renameFamilyCategory(missing.client, VIDEOS, "Videos")).toEqual({ ok: false, error: "not_found" });
    expect(await renameFamilyCategory(f.client, "games", "Videos")).toEqual({ ok: false, error: "not_found" });
    expect(await renameFamilyCategory(f.client, VIDEOS, "")).toEqual({ ok: false, error: "invalid_name" });
    const dup = fakeClient({ write: { data: null, error: { code: "23505" } } });
    expect(await renameFamilyCategory(dup.client, VIDEOS, "Reading")).toEqual({ ok: false, error: "duplicate" });
  });

  it("Delete is a single delete by id", async () => {
    const f = fakeClient();
    expect(await deleteFamilyCategory(f.client, VIDEOS)).toEqual({ ok: true });
    expect(f.writes()).toHaveLength(1);
    expect(f.calls.filter((c) => c.table !== "family_categories")).toHaveLength(0);
    const missing = fakeClient({ write: { data: [], error: null } });
    expect(await deleteFamilyCategory(missing.client, VIDEOS)).toEqual({ ok: false, error: "not_found" });
    const failing = fakeClient({ write: { data: null, error: { code: "XX000" } } });
    expect(await deleteFamilyCategory(failing.client, VIDEOS)).toEqual({ ok: false, error: "failed" });
    expect(await deleteFamilyCategory(f.client, "not-an-id")).toEqual({ ok: false, error: "not_found" });
  });

  it("List sorts by name and fails closed", async () => {
    const f = fakeClient({
      select: {
        data: [
          { id: VIDEOS, name: "videos" },
          { id: READING, name: "Reading" },
        ],
        error: null,
      },
    });
    expect(await listFamilyCategories(f.client)).toEqual({
      ok: true,
      categories: [
        { id: READING, name: "Reading" },
        { id: VIDEOS, name: "videos" },
      ],
    });
    const failing = fakeClient({ select: { data: null, error: { code: "XX000" } } });
    expect(await listFamilyCategories(failing.client)).toEqual({ ok: false, error: "failed" });
  });

  it("Override rows merge globals, then the family's built-in and custom rows", () => {
    expect(
      mergeOverrideRows([
        { domain: "YouTube.com", category: "other", family_id: "fam-1", custom_category_id: VIDEOS },
        { domain: "youtube.com", category: "entertainment", family_id: null },
        { domain: "roblox.com", category: "education", family_id: "fam-1", custom_category_id: null },
      ]),
    ).toEqual({ "youtube.com": VIDEOS, "roblox.com": "education" });
  });

  it("Category keys list built-ins first, then custom by name", () => {
    expect(
      categoryKeys([
        { id: VIDEOS, name: "Videos" },
        { id: READING, name: "reading" },
      ]).slice(-3),
    ).toEqual(["other", READING, VIDEOS]);
  });
});
