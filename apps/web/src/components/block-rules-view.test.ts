import { CATEGORIES } from "@fg/shared";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BlockRulesView, type BlockRulesViewProps } from "./block-rules-view";

const RULES = [
  { id: "rule-games", kind: "category" as const, value: "games" },
  { id: "rule-yt", kind: "domain" as const, value: "youtube.com" },
];

function render(overrides: Partial<BlockRulesViewProps> = {}): string {
  const props: BlockRulesViewProps = { childId: "c1", childName: "Minh", rules: RULES, error: null, ...overrides };
  return renderToStaticMarkup(createElement(BlockRulesView, props));
}

const forms = (html: string) => html.match(/<form[\s\S]*?<\/form>/g) ?? [];

describe("BlockRulesView", () => {
  it("Rules are listed with remove buttons", () => {
    const html = render();
    for (const text of ["Minh", "games", "youtube.com"]) expect(html).toContain(text);
    for (const id of ["rule-games", "rule-yt"]) {
      expect(forms(html).filter((f) => f.includes(id)), id).toHaveLength(1);
    }
  });

  it("Add forms", () => {
    const html = render();
    expect(html).toMatch(/<input[^>]*type="text"/);
    const select = /<select[\s\S]*?<\/select>/.exec(html);
    expect(select).not.toBeNull();
    const values = [...select![0].matchAll(/<option[^>]*value="([^"]*)"/g)].map((m) => m[1]);
    expect(values).toEqual([...CATEGORIES]);
    const labels = [...select![0].matchAll(/<option[^>]*>([^<]*)<\/option>/g)].map((m) => m[1]);
    expect(labels).toEqual(CATEGORIES.map((c) => c.charAt(0).toUpperCase() + c.slice(1)));
  });

  it("Example sites per category", () => {
    const html = render();
    expect(html).toContain("Rules &amp; limits for Minh");
    const games = /<li[^>]*data-category="games"[^>]*>([\s\S]*?)<\/li>/.exec(html)?.[1] ?? "";
    expect(games).toContain("Games");
    expect(games).toContain("roblox.com");
    for (const c of CATEGORIES) {
      const item = new RegExp(`<li[^>]*data-category="${c}"[^>]*>([\\s\\S]*?)<\\/li>`).exec(html)?.[1] ?? "";
      expect((item.match(/<code/g) ?? []).length, c).toBeLessThanOrEqual(4);
    }
    expect(html).toContain('href="/dashboard/categories"');
  });

  it("Listing failure is not shown as empty", () => {
    const html = render({ rules: [], error: "failed" });
    expect(html).toMatch(/could not be loaded or saved/i);
  });

  it("Empty state and error message", () => {
    const invalid = render({ rules: [], error: "invalid_domain" });
    expect(invalid).toContain("No sites blocked");
    expect(invalid).toMatch(/domain/i);
    expect(render({ rules: [], error: "duplicate" })).toContain("already blocked");
    expect(render({ error: "something_else" })).toMatch(/could not be loaded or saved/i);
  });
});

describe("BlockRulesView with custom categories", () => {
  const VIDEOS = "0b6e3c4e-1f0a-4c55-9d1a-2f3b4c5d6e7f";
  it("Custom categories can be blocked and show their name", () => {
    const html = render({
      rules: [...RULES, { id: `custom:${VIDEOS}`, kind: "category", value: VIDEOS }],
      customCategories: [{ id: VIDEOS, name: "School videos" }],
    });
    const select = /<select[\s\S]*?<\/select>/.exec(html)?.[0] ?? "";
    const values = [...select.matchAll(/<option[^>]*value="([^"]*)"/g)].map((m) => m[1]);
    expect(values).toEqual([...CATEGORIES, VIDEOS]);
    expect(select).toContain(">School videos<");
    const list = html.slice(html.indexOf("<ul"));
    expect(list).toContain("School videos");
    expect(forms(html).filter((f) => f.includes(`custom:${VIDEOS}`))).toHaveLength(1);
  });
});
