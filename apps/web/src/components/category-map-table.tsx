"use client";

import { CATEGORIES, type CustomCategory } from "@fg/shared";
import { useState, type ReactElement } from "react";
import type { MapRow, MapSource } from "../lib/category-map";
import { categoryLabel } from "../lib/category-label";
import { categoryColor } from "../lib/usage";
import { input, label, link, pillGrey, table, td, th } from "./ui";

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
export function CategoryMapTable({ rows, customCategories = [] }: { rows: MapRow[]; customCategories?: CustomCategory[] }): ReactElement {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const shown = filterRows(rows, query, category);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={query}
          onChange={valueOf(setQuery)}
          placeholder="Search a website"
          aria-label="Search a website"
          className={`${input} min-w-0 flex-1`}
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
          {customCategories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </div>
      <div className="relative -mx-3 overflow-x-auto">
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
                  <span className="break-words">{r.domain}</span>
                  {r.visited ? <span className={`${pillGrey} ml-2`}>visited this week</span> : null}
                </td>
                <td className={td}>
                  <span className="inline-flex items-center gap-2">
                    <span aria-hidden className="size-2.5 shrink-0 rounded-pill" style={{ backgroundColor: categoryColor(r.category) }} />
                    {categoryLabel(r.category, customCategories)}
                  </span>
                </td>
                <td className={`${td} text-ink-2`}>
                  {SOURCE_LABEL[r.source]}
                  {r.source === "family" && r.builtIn !== r.category ? (
                    <span className="block text-xs">Built-in: {categoryLabel(r.builtIn)}</span>
                  ) : null}
                </td>
                <td className={td}>
                  <a href={`/dashboard/categories?domain=${encodeURIComponent(r.domain)}`} className={link}>
                    Change
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={label}>{shown.length} of {rows.length} websites</p>
    </div>
  );
}
