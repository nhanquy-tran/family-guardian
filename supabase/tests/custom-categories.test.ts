import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { attempt, createDb, createUser, MIGRATIONS_DIR, type Db } from "./harness";

const RLS_VIOLATION = "42501";
const MIGRATION = "20261201041900_family_categories.sql";

type Fam = { userId: string; familyId: string; child: string };

async function scalar<T>(db: Db, sql: string, params: unknown[] = []): Promise<T> {
  const r = await db.query<Record<string, unknown>>(sql, params);
  return Object.values(r.rows[0] as Record<string, unknown>)[0] as T;
}

async function seed(db: Db, label: string): Promise<Fam> {
  const { userId, familyId } = await createUser(db, `Parent ${label}`);
  const child = await scalar<string>(db, "insert into children (family_id, name) values ($1, $2) returning id", [familyId, label]);
  return { userId, familyId, child };
}

const version = (db: Db, childId: string) => scalar<number>(db, "select rules_version from children where id = $1", [childId]);

const createCategory = (db: Db, familyId: string, name: string) =>
  scalar<string>(db, "insert into family_categories (family_id, name) values ($1, $2) returning id", [familyId, name]);

describe("family categories migration", () => {
  let db: Db;
  let a: Fam;
  let b: Fam;

  beforeAll(async () => {
    db = await createDb();
    a = await seed(db, "A");
    b = await seed(db, "B");
  });

  it("Additive only: nothing is dropped, renamed, truncated or retyped", () => {
    const sql = readFileSync(join(MIGRATIONS_DIR, MIGRATION), "utf8")
      .split(/\r?\n/)
      .filter((line) => !line.trim().startsWith("--"))
      .join("\n")
      .toLowerCase();
    for (const word of ["drop ", "truncate", "rename", "delete from", "alter column", " type "]) {
      expect(sql, word).not.toContain(word);
    }
  });

  it("Names are trimmed, 1 to 40 characters and unique per family ignoring case", async () => {
    const own = await seed(db, "Names");
    for (const bad of ["", " padded", "x".repeat(41)]) {
      const res = await attempt(db, { parent: own.userId }, "insert into family_categories (family_id, name) values ($1, $2)", [own.familyId, bad]);
      expect(res.ok, JSON.stringify(bad)).toBe(false);
    }
    const ok = await attempt(db, { parent: own.userId }, "insert into family_categories (family_id, name) values ($1, $2)", [own.familyId, "School videos"]);
    expect(ok.ok).toBe(true);
    const dup = await attempt(db, { parent: own.userId }, "insert into family_categories (family_id, name) values ($1, $2)", [own.familyId, "school VIDEOS"]);
    expect(dup.ok).toBe(false);
    if (!dup.ok) expect(dup.code).toBe("23505");
    const other = await attempt(db, { parent: b.userId }, "insert into family_categories (family_id, name) values ($1, $2)", [b.familyId, "School videos"]);
    expect(other.ok).toBe(true);
  });

  it("At most 30 categories per family", async () => {
    const own = await seed(db, "Many");
    for (let i = 0; i < 30; i++) await createCategory(db, own.familyId, `C${i}`);
    const res = await attempt(db, { parent: own.userId }, "insert into family_categories (family_id, name) values ($1, 'one more')", [own.familyId]);
    expect(res.ok).toBe(false);
  });

  it("Parent sees and writes only own family's categories", async () => {
    const foreign = await createCategory(db, b.familyId, "B only");
    const read = await attempt(db, { parent: a.userId }, "select id from family_categories where id = $1", [foreign]);
    expect(read.ok && read.rows).toEqual([]);
    const upd = await attempt(db, { parent: a.userId }, "update family_categories set name = 'x' where id = $1", [foreign]);
    expect(upd.ok && upd.affected).toBe(0);
    const del = await attempt(db, { parent: a.userId }, "delete from family_categories where id = $1", [foreign]);
    expect(del.ok && del.affected).toBe(0);
    const ins = await attempt(db, { parent: a.userId }, "insert into family_categories (family_id, name) values ($1, 'sneaky')", [b.familyId]);
    expect(ins.ok).toBe(false);
    if (!ins.ok) expect(ins.code).toBe(RLS_VIOLATION);
    const anon = await attempt(db, "anon", "select id from family_categories");
    expect(anon.ok ? anon.rows : []).toEqual([]);
  });

  it("Parent can rename but not move a category to another family", async () => {
    const id = await createCategory(db, a.familyId, "Rename me");
    const rename = await attempt(db, { parent: a.userId }, "update family_categories set name = 'Renamed' where id = $1", [id]);
    expect(rename.ok && rename.affected).toBe(1);
    const move = await attempt(db, { parent: a.userId }, "update family_categories set family_id = $2 where id = $1", [id, b.familyId]);
    expect(move.ok).toBe(false);
  });

  it("A site override points only at the family's own category", async () => {
    const own = await createCategory(db, a.familyId, "Own sites");
    const foreign = await createCategory(db, b.familyId, "Foreign sites");
    const ok = await attempt(
      db,
      { parent: a.userId },
      "insert into domain_categories (family_id, domain, category, custom_category_id) values ($1, 'own-custom.test', 'other', $2)",
      [a.familyId, own],
    );
    expect(ok.ok).toBe(true);
    const cross = await attempt(
      db,
      { parent: a.userId },
      "insert into domain_categories (family_id, domain, category, custom_category_id) values ($1, 'cross-custom.test', 'other', $2)",
      [a.familyId, foreign],
    );
    expect(cross.ok).toBe(false);
    const builtIn = await attempt(
      db,
      { parent: a.userId },
      "insert into domain_categories (family_id, domain, category, custom_category_id) values ($1, 'games-custom.test', 'games', $2)",
      [a.familyId, own],
    );
    expect(builtIn.ok).toBe(false);
    const global = await attempt(
      db,
      "service",
      "insert into domain_categories (family_id, domain, category, custom_category_id) values (null, 'global-custom.test', 'other', $1)",
      [own],
    );
    expect(global.ok).toBe(false);
  });

  it("Limits and blocks accept only the family's own child and category", async () => {
    const own = await createCategory(db, a.familyId, "Limit me");
    const foreign = await createCategory(db, b.familyId, "Not yours");
    for (const table of ["child_custom_category_limits", "child_custom_category_blocks"]) {
      const cols = table.endsWith("limits") ? "(child_id, category_id, minutes_per_day) values ($1, $2, 30)" : "(child_id, category_id) values ($1, $2)";
      const ok = await attempt(db, { parent: a.userId }, `insert into ${table} ${cols}`, [a.child, own]);
      expect(ok.ok, table).toBe(true);
      const foreignCategory = await attempt(db, { parent: a.userId }, `insert into ${table} ${cols}`, [a.child, foreign]);
      expect(foreignCategory.ok, table).toBe(false);
      if (!foreignCategory.ok) expect(foreignCategory.code).toBe(RLS_VIOLATION);
      const foreignChild = await attempt(db, { parent: a.userId }, `insert into ${table} ${cols}`, [b.child, own]);
      expect(foreignChild.ok, table).toBe(false);
      const read = await attempt(db, { parent: b.userId }, `select * from ${table} where child_id = $1`, [a.child]);
      expect(read.ok && read.rows, table).toEqual([]);
      const del = await attempt(db, { parent: b.userId }, `delete from ${table} where child_id = $1`, [a.child]);
      expect(del.ok && del.affected, table).toBe(0);
    }
    const tooShort = await attempt(db, { parent: a.userId }, "update child_custom_category_limits set minutes_per_day = 4 where child_id = $1", [a.child]);
    expect(tooShort.ok).toBe(false);
  });

  it("Delete moves sites back and removes limits and blocks, bumping the rules version", async () => {
    const fam = await seed(db, "Delete");
    const id = await createCategory(db, fam.familyId, "Gone soon");
    await db.query("insert into domain_categories (family_id, domain, category, custom_category_id) values ($1, 'gone.test', 'other', $2)", [fam.familyId, id]);
    await db.query("insert into domain_categories (family_id, domain, category) values ($1, 'kept.test', 'games')", [fam.familyId]);
    await db.query("insert into child_custom_category_limits (child_id, category_id, minutes_per_day) values ($1, $2, 30)", [fam.child, id]);
    await db.query("insert into child_custom_category_blocks (child_id, category_id) values ($1, $2)", [fam.child, id]);
    const before = await version(db, fam.child);

    const del = await attempt(db, { parent: fam.userId }, "delete from family_categories where id = $1", [id]);
    expect(del.ok && del.affected).toBe(1);

    expect(await scalar<number>(db, "select count(*)::int from domain_categories where family_id = $1 and domain = 'gone.test'", [fam.familyId])).toBe(0);
    expect(await scalar<number>(db, "select count(*)::int from domain_categories where family_id = $1 and domain = 'kept.test'", [fam.familyId])).toBe(1);
    expect(await scalar<number>(db, "select count(*)::int from child_custom_category_limits where category_id = $1", [id])).toBe(0);
    expect(await scalar<number>(db, "select count(*)::int from child_custom_category_blocks where category_id = $1", [id])).toBe(0);
    expect(await version(db, fam.child)).toBeGreaterThan(before);
  });

  it("Rename, limit and block changes bump the rules version", async () => {
    const fam = await seed(db, "Bump");
    const id = await createCategory(db, fam.familyId, "Bumpy");
    let v = await version(db, fam.child);
    await db.query("update family_categories set name = 'Bumpier' where id = $1", [id]);
    expect(await version(db, fam.child)).toBeGreaterThan(v);
    v = await version(db, fam.child);
    await db.query("insert into child_custom_category_limits (child_id, category_id, minutes_per_day) values ($1, $2, 30)", [fam.child, id]);
    expect(await version(db, fam.child)).toBeGreaterThan(v);
    v = await version(db, fam.child);
    await db.query("insert into child_custom_category_blocks (child_id, category_id) values ($1, $2)", [fam.child, id]);
    expect(await version(db, fam.child)).toBeGreaterThan(v);
  });

  it("Deleting the family removes its categories", async () => {
    const fam = await seed(db, "Family gone");
    const id = await createCategory(db, fam.familyId, "With family");
    await db.query("insert into domain_categories (family_id, domain, category, custom_category_id) values ($1, 'fam-gone.test', 'other', $2)", [fam.familyId, id]);
    await db.query("delete from families where id = $1", [fam.familyId]);
    expect(await scalar<number>(db, "select count(*)::int from family_categories where id = $1", [id])).toBe(0);
  });
});
