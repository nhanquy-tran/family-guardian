import { CATEGORIES } from "@fg/shared";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { MapRow } from "../lib/category-map";
import { filterRows, valueOf } from "./category-map-table";
import { CategoryMapView, type CategoryMapViewProps } from "./category-map-view";

const here = dirname(fileURLToPath(import.meta.url));

const NEWS: MapRow = { domain: "vnexpress.net", category: "news", builtIn: "news", source: "built-in", override: null, visited: true };
const CHANGED: MapRow = {
  domain: "vnexpress.net",
  category: "education",
  builtIn: "news",
  source: "family",
  override: { id: "ov-1", domain: "vnexpress.net" },
  visited: true,
};
const ROBLOX: MapRow = { domain: "roblox.com", category: "games", builtIn: "games", source: "built-in", override: null, visited: false };

function render(props: Partial<CategoryMapViewProps> = {}): string {
  return renderToStaticMarkup(createElement(CategoryMapView, { rows: [NEWS, ROBLOX], checked: null, error: null, ...props }));
}

const forms = (html: string) => html.match(/<form[\s\S]*?<\/form>/g) ?? [];
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("CategoryMapView", () => {
  it("Checked site pre-selects its current category", () => {
    const html = render({ checked: NEWS });
    expect(text(html)).toMatch(/vnexpress\.net is in News \(built-in\)/);
    const change = forms(html).find((f) => f.includes('name="from"'));
    expect(change).toBeDefined();
    expect(change).toMatch(/<input[^>]*type="hidden"[^>]*name="domain"[^>]*value="vnexpress\.net"|<input[^>]*name="domain"[^>]*type="hidden"[^>]*value="vnexpress\.net"/);
    expect(change).toMatch(/name="from"[^>]*value="news"|value="news"[^>]*name="from"/);
    const select = /<select[^>]*name="category"[\s\S]*?<\/select>/.exec(change ?? "")?.[0] ?? "";
    expect([...select.matchAll(/<option[^>]*value="([^"]*)"/g)].map((m) => m[1])).toEqual([...CATEGORIES]);
    expect(select).toMatch(/<option[^>]*value="news"[^>]*selected/);
    expect(select.match(/selected/g)).toHaveLength(1);
  });

  it("Changed site offers reset to built-in", () => {
    const html = render({ checked: CHANGED });
    expect(text(html)).toContain("Education");
    expect(text(html)).toContain("Built-in: News");
    const reset = forms(html).find((f) => f.includes('value="ov-1"'));
    expect(reset).toBeDefined();
    expect(/<button[^>]*>[\s\S]*?<\/button>/.exec(reset ?? "")?.[0]).toContain("vnexpress.net");
  });

  it("Confirmation messages", () => {
    expect(text(render({ changed: { domain: "vnexpress.net", from: "news", to: "education" } }))).toContain("vnexpress.net: News → Education");
    expect(text(render({ changed: { domain: "kidsite.example", from: null, to: "education" } }))).toContain("kidsite.example: Education");
    expect(text(render({ error: "something_else" }))).toContain("Your change could not be saved");
    expect(text(render({ reset: { domain: "vnexpress.net", category: "news" } }))).toMatch(/vnexpress\.net is back to News/);
  });

  it("Table lists the map with links to change", () => {
    const html = render({ rows: [CHANGED, ROBLOX] });
    const t = text(html);
    for (const s of ["vnexpress.net", "Education", "Your change", "roblox.com", "Games", "Built-in"]) expect(t).toContain(s);
    expect(text(render({ rows: [{ ...ROBLOX, domain: "kidsite.example", category: "other", builtIn: "other", source: "unlisted" }] }))).toContain(
      "Not in the list",
    );
    expect(html).toContain('href="/dashboard/categories?domain=vnexpress.net"');
    expect(html).toContain('href="/dashboard/categories?domain=roblox.com"');
    expect(html).toMatch(/<input[^>]*type="search"/);
    const filter = /<select[^>]*aria-label="Filter by category"[\s\S]*?<\/select>/.exec(html)?.[0] ?? "";
    expect([...filter.matchAll(/<option[^>]*>([^<]*)<\/option>/g)].map((m) => m[1])).toEqual([
      "All",
      ...CATEGORIES.map((c) => c.charAt(0).toUpperCase() + c.slice(1)),
    ]);
  });

  it("Errors and loading failure", () => {
    const messages = ["invalid_domain", "invalid_category", "not_found", "failed"].map(
      (error) => /<p[^>]*role="alert"[^>]*>([\s\S]*?)<\/p>/.exec(render({ error }))?.[1] ?? "",
    );
    for (const m of messages) expect(m.trim().length).toBeGreaterThan(0);
    expect(new Set(messages).size).toBe(4);
    const failed = render({ rows: null });
    expect(failed).toMatch(/could not be loaded/i);
    expect(failed).not.toContain("<table");
  });

  it("Filtering by search and category", () => {
    const rows = [CHANGED, ROBLOX];
    expect(filterRows(rows, "", "all")).toHaveLength(2);
    expect(filterRows(rows, " VNEX ", "all").map((r) => r.domain)).toEqual(["vnexpress.net"]);
    expect(filterRows(rows, "", "games").map((r) => r.domain)).toEqual(["roblox.com"]);
    expect(filterRows(rows, "roblox", "education")).toEqual([]);
    const seen: string[] = [];
    valueOf((v) => seen.push(v))({ target: { value: "games" } });
    expect(seen).toEqual(["games"]);
  });

  it("Visited rows and covered subdomains are labelled", () => {
    const sub: MapRow = { ...CHANGED, domain: "m.vnexpress.net", visited: true };
    const html = text(render({ rows: [sub], checked: sub }));
    expect(html).toContain("visited this week");
    expect(html).toContain("your change applies to all of vnexpress.net");
    expect(html).toContain("Built-in: News");
  });

  it("Design tokens and width", () => {
    for (const file of ["category-map-view.tsx", "category-map-table.tsx"]) {
      const source = readFileSync(join(here, file), "utf8");
      expect(source, file).toMatch(/from "\.\/ui"/);
      for (const banned of ["w-[", "min-w-[", "whitespace-nowrap"]) expect(source, file).not.toContain(banned);
    }
  });
});

describe("CategoryMapView with custom categories", () => {
  const VIDEOS = "0b6e3c4e-1f0a-4c55-9d1a-2f3b4c5d6e7f";
  const READING = "7d1c2b3a-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
  const custom = [
    { id: VIDEOS, name: "School videos" },
    { id: READING, name: "Reading" },
  ];

  it("Your categories card: add, rename and delete forms", () => {
    const html = render({ customCategories: custom });
    const t = text(html);
    expect(t).toContain("Your categories");
    const add = forms(html).find((f) => f.includes("Add category"));
    expect(add).toMatch(/name="name"/);
    expect(add).toMatch(/maxLength="40"/);
    for (const id of [VIDEOS, READING]) {
      const own = forms(html).filter((f) => f.includes(`value="${id}"`));
      expect(own.some((f) => f.includes("Rename")), id).toBe(true);
      expect(own.some((f) => f.includes("Delete")), id).toBe(true);
    }
    expect(t.indexOf("Reading")).toBeLessThan(t.indexOf("School videos"));
  });

  it("Without custom categories the card only offers Add category", () => {
    const html = render();
    expect(text(html)).toContain("Your categories");
    expect(forms(html).filter((f) => f.includes("Rename"))).toHaveLength(0);
    expect(forms(html).some((f) => f.includes("Add category"))).toBe(true);
  });

  it("Move to lists custom categories after the built-in ones, and a custom site reads as its name", () => {
    const row: MapRow = { ...CHANGED, domain: "youtube.com", category: VIDEOS, builtIn: "entertainment", override: { id: "ov-9", domain: "youtube.com" } };
    const html = render({ checked: row, customCategories: custom });
    const change = forms(html).find((f) => f.includes('name="from"')) ?? "";
    const values = [...change.matchAll(/<option[^>]*value="([^"]*)"/g)].map((m) => m[1]);
    expect(values).toEqual([...CATEGORIES, READING, VIDEOS]);
    expect(text(html)).toMatch(/youtube\.com is in School videos \(your change\)/);
    expect(text(html)).not.toContain(VIDEOS);
  });

  it("Category errors are explained", () => {
    expect(render({ error: "duplicate" })).toContain("A category with that name already exists");
    expect(render({ error: "invalid_name" })).toContain("1 to 40 characters");
    expect(render({ error: "too_many" })).toContain("up to 30");
  });

  it("A move into a custom category is confirmed with its name", () => {
    const html = render({ customCategories: custom, changed: { domain: "youtube.com", from: "entertainment", to: VIDEOS } });
    expect(text(html)).toContain("youtube.com: Entertainment → School videos");
  });
});
