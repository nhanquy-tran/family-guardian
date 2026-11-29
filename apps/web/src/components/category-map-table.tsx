"use client";

import { CATEGORIES, type Category } from "@fg/shared";
import { useState, type ReactElement } from "react";
import type { MapRow, MapSource } from "../lib/category-map";
import { input, pillAccent, pillGrey, table, td, th } from "./ui";

export const categoryLabel = (c: Category): string => c.charAt(0).toUpperCase() + c.slice(1);

const SOURCE_LABEL: Record<MapSource, string> = { "built-in": "Built-in", family: "Your change", unlisted: "Not in the list" };

/** Turns an input or select change into its value, for useState setters. */
export const valueOf =
  (set: (value: string) => void) =>
  (event: { target: { value: string } }): void =>
    set(event.target.value);

export function filterRows(rows: MapRow[], query: string, category: string): MapRow[] {
  const q = query.trim().toLowerCase();
  return rows.filter((r) => (category === "all" || r.category === category) && (!q || r.domain.includes(q)));
}

/** Searchable mapping table; renders every row on the server so it works without JavaScript. */
export function CategoryMapTable({ rows }: { rows: MapRow[] }): ReactElement {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const shown = filterRows(rows, query, category);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <input
          type="search"
          value={query}
          onChange={valueOf(setQuery)}
          placeholder="Search a website"
          aria-label="Search a website"
          className={input}
        />
        <select
          value={category}
          onChange={valueOf(setCategory)}
          aria-label="Filter by category"
          className={input}
        >
          <option value="all">All</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{categoryLabel(c)}</option>
          ))}
        </select>
        <span className="self-center text-sm text-ink-2">{shown.length} of {rows.length} websites</span>
      </div>
      <div className="overflow-x-auto">
        <table className={table}>
          <thead>
            <tr>
              <th className={th}>Website</th>
              <th className={th}>Category</th>
              <th className={th}>Source</th>
              <th className={th}><span className="sr-only">Change</span></th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.domain}>
                <td className={td}>
                  {r.domain}
                  {r.visited ? <span className="ml-2 text-xs text-ink-2">visited this week</span> : null}
                </td>
                <td className={td}><span className={r.source === "family" ? pillAccent : pillGrey}>{categoryLabel(r.category)}</span></td>
                <td className={td}>
                  {SOURCE_LABEL[r.source]}
                  {r.source === "family" && r.builtIn !== r.category ? (
                    <span className="block text-xs text-ink-2">Built-in: {categoryLabel(r.builtIn)}</span>
                  ) : null}
                </td>
                <td className={td}>
                  <a href={`/dashboard/categories?domain=${encodeURIComponent(r.domain)}`} className="text-accent-ink underline">
                    Change
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
