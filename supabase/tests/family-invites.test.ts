import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { attempt, createDb, createUser, MIGRATIONS_DIR, type Db } from "./harness";

const MIGRATION = readdirSync(MIGRATIONS_DIR).find((f) => f.endsWith("_family_invites.sql")) ?? "";

type User = { userId: string; familyId: string; email: string };

async function scalar<T>(db: Db, sql: string, params: unknown[] = []): Promise<T> {
  const r = await db.query<Record<string, unknown>>(sql, params);
  return Object.values((r.rows[0] ?? {}) as Record<string, unknown>)[0] as T;
}

async function signUp(db: Db, email: string, name?: string): Promise<User> {
  const userId = randomUUID();
  await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3::jsonb)", [
    userId,
    email,
    JSON.stringify(name ? { full_name: name } : {}),
  ]);
  const familyId = await scalar<string>(db, "select family_id from parents where user_id = $1", [userId]);
  return { userId, familyId, email };
}

const unique = (label: string) => `${label}-${randomUUID().slice(0, 8)}@example.com`;

const invite = (db: Db, by: User, email: string) =>
  attempt(db, { parent: by.userId }, "insert into family_invites (family_id, email, invited_by) values ($1, $2, $3) returning id", [
    by.familyId,
    email,
    by.userId,
  ]);

const inviteAsService = (db: Db, by: User, email: string, expiresAt?: string) =>
  scalar<string>(
    db,
    "insert into family_invites (family_id, email, invited_by, expires_at) values ($1, $2, $3, coalesce($4::timestamptz, now() + interval '14 days')) returning id",
    [by.familyId, email, by.userId, expiresAt ?? null],
  );

const familyOf = (db: Db, userId: string) => scalar<string>(db, "select family_id from parents where user_id = $1", [userId]);
const familyExists = async (db: Db, id: string) => (await scalar<number>(db, "select count(*)::int from families where id = $1", [id])) === 1;

describe("family invites migration", () => {
  let db: Db;

  beforeAll(async () => {
    db = await createDb();
  });

  it("is additive: no drop, truncate, rename or retype, and deletes only inside functions", () => {
    expect(MIGRATION).not.toBe("");
    const outsideFunctions = readFileSync(join(MIGRATIONS_DIR, MIGRATION), "utf8")
      .replace(/\$([A-Za-z_]*)\$[\s\S]*?\$\1\$/g, "''")
      .split(/\r?\n/)
      .filter((line) => !line.trim().startsWith("--"))
      .join("\n")
      .toLowerCase();
    for (const word of ["drop ", "truncate", "rename", "delete from", "alter column", " type "]) {
      expect(outsideFunctions, word).not.toContain(word);
    }
  });

  it("E-mail shape", async () => {
    const a = await signUp(db, unique("shape"));
    for (const bad of ["", "Mixed@Example.com", " a@b.co", "no-at.example", "a@b", `${"x".repeat(243)}@example.com`]) {
      const res = await invite(db, a, bad);
      expect(res.ok, JSON.stringify(bad)).toBe(false);
    }
    expect((await invite(db, a, "lan@example.com")).ok).toBe(true);
  });

  it("One open invite per e-mail, five per family", async () => {
    const a = await signUp(db, unique("limits"));
    expect((await invite(db, a, "twice@example.com")).ok).toBe(true);
    const dup = await invite(db, a, "twice@example.com");
    expect(dup.ok).toBe(false);
    if (!dup.ok) expect(dup.code).toBe("23505");
    for (let i = 0; i < 4; i++) expect((await invite(db, a, `p${i}@example.com`)).ok).toBe(true);
    const sixth = await invite(db, a, "sixth@example.com");
    expect(sixth.ok).toBe(false);
    if (!sixth.ok) expect(sixth.code).toBe("23514");

    const b = await signUp(db, unique("expired"));
    await inviteAsService(db, b, "again@example.com", "2020-01-01T00:00:00Z");
    expect((await invite(db, b, "again@example.com")).ok).toBe(true);
  });

  it("Existing parent cannot be invited", async () => {
    const a = await signUp(db, unique("Self").replace("Self", "SELF"));
    const res = await invite(db, a, a.email.toLowerCase());
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe("23505");
  });

  it("Family-scoped access", async () => {
    const a = await signUp(db, unique("scope-a"));
    const b = await signUp(db, unique("scope-b"));
    const aInvite = await inviteAsService(db, a, unique("for-a"));
    const bInvite = await inviteAsService(db, b, unique("for-b"));

    const seen = await attempt(db, { parent: a.userId }, "select id from family_invites");
    expect(seen.ok && seen.rows.map((r) => r.id)).toEqual([aInvite]);

    const intoB = await attempt(db, { parent: a.userId }, "insert into family_invites (family_id, email, invited_by) values ($1, 'x@example.com', $2)", [
      b.familyId,
      a.userId,
    ]);
    expect(intoB.ok).toBe(false);
    const asOther = await attempt(db, { parent: a.userId }, "insert into family_invites (family_id, email, invited_by) values ($1, 'y@example.com', $2)", [
      a.familyId,
      b.userId,
    ]);
    expect(asOther.ok).toBe(false);
    const withExpiry = await attempt(
      db,
      { parent: a.userId },
      "insert into family_invites (family_id, email, invited_by, expires_at) values ($1, 'z@example.com', $2, now() + interval '1 year')",
      [a.familyId, a.userId],
    );
    expect(withExpiry.ok).toBe(false);
    const withAccepted = await attempt(
      db,
      { parent: a.userId },
      "insert into family_invites (family_id, email, invited_by, accepted_at) values ($1, 'w@example.com', $2, now())",
      [a.familyId, a.userId],
    );
    expect(withAccepted.ok).toBe(false);

    const update = await attempt(db, { parent: a.userId }, "update family_invites set expires_at = now() + interval '1 year' where id = $1", [aInvite]);
    expect(update.ok).toBe(false);
    if (!update.ok) expect(update.code).toBe("42501");

    const delB = await attempt(db, { parent: a.userId }, "delete from family_invites where id = $1", [bInvite]);
    expect(delB.ok && delB.affected).toBe(0);
    const delA = await attempt(db, { parent: a.userId }, "delete from family_invites where id = $1", [aInvite]);
    expect(delA.ok && delA.affected).toBe(1);

    const anon = await attempt(db, "anon", "select id from family_invites");
    expect(anon.ok ? anon.rows : []).toEqual([]);
  });

  it("New user with an invite", async () => {
    const a = await signUp(db, unique("host"), "Host");
    const email = unique("lan");
    const id = await inviteAsService(db, a, email);
    const families = await scalar<number>(db, "select count(*)::int from families");
    const lan = await signUp(db, email.replace("lan", "Lan").toUpperCase());
    expect(lan.familyId).toBe(a.familyId);
    expect(await scalar<number>(db, "select count(*)::int from families")).toBe(families);
    expect(await scalar<string | null>(db, "select accepted_at from family_invites where id = $1", [id])).not.toBeNull();
  });

  it("Expired invite is ignored", async () => {
    const a = await signUp(db, unique("host-exp"));
    const email = unique("late");
    await inviteAsService(db, a, email, "2020-01-01T00:00:00Z");
    const late = await signUp(db, email, "Late");
    expect(late.familyId).not.toBe(a.familyId);
    expect(await scalar<string>(db, "select name from families where id = $1", [late.familyId])).toBe("Late");
  });

  it("Joins from an empty family", async () => {
    const a = await signUp(db, unique("join-host"), "Nguyen family");
    const u = await signUp(db, unique("joiner"));
    const id = await inviteAsService(db, a, u.email);
    const pending = await attempt(db, { parent: u.userId }, "select family_name from pending_family_invite()");
    expect(pending.ok && pending.rows).toEqual([{ family_name: "Nguyen family" }]);
    const res = await attempt(db, { parent: u.userId }, "select accept_family_invite() as status");
    expect(res.ok && res.rows[0]?.status).toBe("joined");
    expect(await familyOf(db, u.userId)).toBe(a.familyId);
    expect(await familyExists(db, u.familyId)).toBe(false);
    expect(await scalar<string | null>(db, "select accepted_at from family_invites where id = $1", [id])).not.toBeNull();
    const after = await attempt(db, { parent: u.userId }, "select family_name from pending_family_invite()");
    expect(after.ok && after.rows).toEqual([]);
  });

  it("Family with data cannot join", async () => {
    const a = await signUp(db, unique("busy-host"));
    const withChild = await signUp(db, unique("has-child"));
    await db.query("insert into children (family_id, name) values ($1, 'Mia')", [withChild.familyId]);
    const withParent = await signUp(db, unique("has-parent"));
    await signUp(db, unique("second")).then((s) =>
      db.query("update parents set family_id = $1 where user_id = $2", [withParent.familyId, s.userId]),
    );
    for (const u of [withChild, withParent]) {
      await inviteAsService(db, a, u.email);
      const pending = await attempt(db, { parent: u.userId }, "select family_name from pending_family_invite()");
      expect(pending.ok && pending.rows).toEqual([]);
      const res = await attempt(db, { parent: u.userId }, "select accept_family_invite() as status");
      expect(res.ok && res.rows[0]?.status).toBe("family_not_empty");
      expect(await familyOf(db, u.userId)).toBe(u.familyId);
      expect(await familyExists(db, u.familyId)).toBe(true);
    }
  });

  it("No invite", async () => {
    const lonely = await signUp(db, unique("lonely"));
    const host = await signUp(db, unique("old-host"));
    const expired = await signUp(db, unique("expired-join"));
    await inviteAsService(db, host, expired.email, "2020-01-01T00:00:00Z");
    for (const u of [lonely, expired]) {
      const res = await attempt(db, { parent: u.userId }, "select accept_family_invite() as status");
      expect(res.ok && res.rows[0]?.status).toBe("no_invite");
      expect(await familyOf(db, u.userId)).toBe(u.familyId);
    }
    const anon = await attempt(db, "anon", "select accept_family_invite() as status");
    expect(anon.ok).toBe(false);
    const noSession = await attempt(db, { parent: "" }, "select accept_family_invite() as status");
    expect(noSession.ok && noSession.rows[0]?.status).toBe("no_invite");
  });

  it("List", async () => {
    const a1 = await signUp(db, unique("a1"));
    const a2email = unique("a2");
    await inviteAsService(db, a1, a2email);
    await signUp(db, a2email);
    const other = await signUp(db, unique("other"));
    const res = await attempt(db, { parent: a1.userId }, "select user_id, email, joined_at from family_parents()");
    expect(res.ok).toBe(true);
    const emails = res.ok ? res.rows.map((r) => r.email).sort() : [];
    expect(emails).toEqual([a1.email, a2email].sort());
    expect(emails).not.toContain(other.email);
    const anon = await attempt(db, "anon", "select * from family_parents()");
    expect(anon.ok).toBe(false);
  });

  it("Remove", async () => {
    const a1 = await signUp(db, unique("r1"));
    const a2email = unique("r2");
    await inviteAsService(db, a1, a2email);
    const a2 = await signUp(db, a2email, "Second Parent");
    expect(a2.familyId).toBe(a1.familyId);
    const b = await signUp(db, unique("rb"));

    const self = await attempt(db, { parent: a1.userId }, "select remove_family_parent($1) as status", [a1.userId]);
    expect(self.ok && self.rows[0]?.status).toBe("self");
    const foreign = await attempt(db, { parent: a1.userId }, "select remove_family_parent($1) as status", [b.userId]);
    expect(foreign.ok && foreign.rows[0]?.status).toBe("not_found");
    expect(await familyOf(db, b.userId)).toBe(b.familyId);
    expect(await familyOf(db, a1.userId)).toBe(a1.familyId);

    const removed = await attempt(db, { parent: a1.userId }, "select remove_family_parent($1) as status", [a2.userId]);
    expect(removed.ok && removed.rows[0]?.status).toBe("removed");
    const newFamily = await familyOf(db, a2.userId);
    expect(newFamily).not.toBe(a1.familyId);
    expect(await scalar<string>(db, "select name from families where id = $1", [newFamily])).toBe("Second Parent");
    expect(await scalar<number>(db, "select count(*)::int from children where family_id = $1", [newFamily])).toBe(0);
    const list = await attempt(db, { parent: a1.userId }, "select email from family_parents()");
    expect(list.ok && list.rows).toEqual([{ email: a1.email }]);

    const gone = await attempt(db, { parent: a2.userId }, "select remove_family_parent($1) as status", [a1.userId]);
    expect(gone.ok && gone.rows[0]?.status).toBe("not_found");
    const anon = await attempt(db, "anon", "select remove_family_parent($1)", [a1.userId]);
    expect(anon.ok).toBe(false);
  });

  it("Purge", async () => {
    const a = await signUp(db, unique("purge"));
    const accepted = await inviteAsService(db, a, unique("acc"));
    await db.query("update family_invites set accepted_at = now() where id = $1", [accepted]);
    const expired = await inviteAsService(db, a, unique("exp"), "2020-01-01T00:00:00Z");
    const open = await inviteAsService(db, a, unique("open"));
    const denied = await attempt(db, { parent: a.userId }, "select purge_family_invites()");
    expect(denied.ok).toBe(false);
    expect((await attempt(db, "service", "select purge_family_invites()")).ok).toBe(true);
    const left = await db.query<{ id: string }>("select id from family_invites where id = any($1)", [[accepted, expired, open]]);
    expect(left.rows.map((r) => r.id)).toEqual([open]);
  });

  it("first sign-in without an invite still creates a family", async () => {
    const { familyId } = await createUser(db, "Solo");
    expect(await scalar<string>(db, "select name from families where id = $1", [familyId])).toBe("Solo");
  });
});
