import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ParentsData } from "../lib/family-parents";
import { ParentsCard, type ParentsCardProps } from "./parents-card";

const inviteAction = async () => {};
const cancelAction = async () => {};
const removeAction = async () => {};

const loaded: ParentsData = {
  ok: true,
  parents: [
    { userId: "u-me", email: "me@example.com", joinedAt: "2026-11-01T00:00:00Z", you: true },
    { userId: "u-other", email: "other@example.com", joinedAt: "2026-12-01T00:00:00Z", you: false },
  ],
  invites: [{ id: "i1", email: "new@example.com", createdAt: "2026-12-06T00:00:00Z", expiresAt: "2026-12-20T00:00:00Z" }],
};

function render(extra: Partial<ParentsCardProps> = {}): string {
  return renderToStaticMarkup(
    createElement(ParentsCard, {
      data: loaded,
      confirmRemoveId: null,
      signInUrl: "https://app.test/login",
      inviteAction,
      cancelAction,
      removeAction,
      ...extra,
    }),
  );
}

const count = (html: string, needle: string | RegExp) => (html.match(new RegExp(needle, "g")) ?? []).length;

describe("ParentsCard", () => {
  it("Card content", () => {
    const html = render();
    expect(html).toContain("Parents");
    expect(html).toContain("me@example.com");
    expect(html).toContain("other@example.com");
    expect(count(html, "\\(you\\)")).toBe(1);
    expect(html).toMatch(/me@example\.com[^<]*<\/span>\s*<span[^>]*>\(you\)/);
    expect(count(html, 'href="/dashboard/settings\\?removeParent=')).toBe(1);
    expect(html).toContain('href="/dashboard/settings?removeParent=u-other"');
    expect(html).toContain("new@example.com");
    expect(html).toMatch(/<input[^>]*name="inviteId"[^>]*value="i1"/);
    expect(html).toMatch(/<button[^>]*>Cancel<\/button>/);
    expect(html).toMatch(/<input(?=[^>]*name="email")(?=[^>]*inputMode="email")[^>]*>/);
    expect(html).not.toContain('type="email"');
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*>Invite<\/button>/);
    expect(html).not.toContain('role="alertdialog"');
  });

  it("Remove needs confirmation", () => {
    const html = render({ confirmRemoveId: "u-other" });
    const dialog = html.match(/<div role="alertdialog"[\s\S]*?<\/div><\/div>/)?.[0] ?? "";
    expect(dialog).toContain("other@example.com");
    expect(dialog).toMatch(/<input[^>]*name="userId"[^>]*value="u-other"/);
    expect(count(html, 'name="userId"')).toBe(1);
    expect(dialog).toContain('href="/dashboard/settings"');
  });

  it("does not confirm removing yourself", () => {
    expect(render({ confirmRemoveId: "u-me" })).not.toContain('role="alertdialog"');
  });

  it("Load failure", () => {
    const html = render({ data: { ok: false } });
    expect(html).toContain("Could not load parents");
    expect(html).not.toContain("me@example.com");
    expect(html).not.toContain('name="email"');
  });

  it("shows notices and readable errors", () => {
    expect(render({ notice: "sent" })).toContain("Invite sent");
    const nomail = render({ notice: "nomail" });
    expect(nomail).toContain("could not send the e-mail");
    expect(nomail).toContain("https://app.test/login");
    expect(render({ error: "too-many" })).toContain("at most 5 open invites");
    expect(render({ error: "bogus" })).not.toContain('role="alert"');
  });

  it("says when there are no open invites", () => {
    const html = render({ data: { ...loaded, invites: [] } as ParentsData });
    expect(html).toContain("No open invites");
  });
});
