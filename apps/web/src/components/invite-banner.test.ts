import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { InviteBanner } from "./invite-banner";

const action = async () => {};
const render = (familyName: string | null, error?: string) =>
  renderToStaticMarkup(createElement(InviteBanner, { familyName, error, action }));

describe("InviteBanner", () => {
  it("Banner", () => {
    const html = render("Nguyen family");
    expect(html).toContain("You were invited to join Nguyen family");
    expect(html).toMatch(/<form[\s\S]*<button[^>]*type="submit"[^>]*>Join<\/button>[\s\S]*<\/form>/);
  });

  it("renders nothing without an invite or error", () => {
    expect(render(null)).toBe("");
  });

  it("shows a readable error after a failed join", () => {
    const html = render(null, "family_not_empty");
    expect(html).toContain('role="alert"');
    expect(html).toContain("no children and no other parent");
    expect(render(null, "unknown")).toBe("");
  });
});
