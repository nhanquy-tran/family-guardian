# Design: custom categories (#239)

Decision record: ADR 0026.

## Keys
A category key is a built-in name (`games`) or a custom category's uuid. The two sets never overlap, so every map that was `Record<Category, …>` becomes `Record<CategoryKey, …>` and the code tells them apart with `isBuiltInCategory` / `isCustomCategoryId` (`packages/shared/src/custom-categories.ts`).

`categoryKeyOf(domain, overrides)` wraps `categorize`: `categorize` returns an override's value as stored, so passing a map whose values can be custom ids gives the same most-specific-host rule and seed fallback. `categorize`'s signature is untouched (#240 changes its body in parallel).

## Data
- `family_categories (id, family_id, name, created_at)`: unique `(family_id, lower(name))`, name trimmed and 1 to 40 characters, at most 30 per family (trigger), RLS on family. Parents may update `name` only (column grant).
- `domain_categories.custom_category_id`: composite foreign key `(family_id, custom_category_id)` to `family_categories (family_id, id)` `on delete cascade`, so a row can only point at its own family's category. A custom row keeps `category = 'other'` (check constraint) for old readers. One family row per domain stays (existing unique key), so a site is in exactly one category.
- `child_custom_category_limits (child_id, category_id, minutes_per_day)` and `child_custom_category_blocks (child_id, category_id)`: RLS requires both the child and the category in the parent's family.
- Rules-version triggers: limits and blocks use `bump_rules_version`, `family_categories` uses `bump_family_rules_version` (a rename changes the block page name). Cascaded deletes fire the same triggers.

Delete is one `delete from family_categories`; the cascades move sites back (their family row disappears, so the built-in or global category applies) and remove limits and blocks atomically. Nothing to ask, nothing half done.

## Contract (backward compatible)
| Field | Where | Old extension |
|---|---|---|
| `customCategories [{id, name}]` (max 30) | rules | stripped |
| `customOverrides {domain: id}` (max 5000) | rules | stripped |
| `customLimits [{id, minutesPerDay}]` | rules | stripped |
| `otherCustomUsage {day, seconds: {id: n}}` | heartbeat, rules | stripped |

The three rules fields are sent only when the family has custom categories, so other families get byte-for-byte the old shape. `categoryOverrides` keeps the global and the family's built-in rows only. `otherUsage` no longer counts sites in a custom category (they are in `otherCustomUsage`). Category blocks on custom categories are expanded server-side into `domains`, so they also work on old extensions.

## Extension 0.4.0
`syncRules` merges custom limits into `rulesLimits` (key = id) and custom overrides into `rulesOverrides`, and stores `rulesCustomNames`. Everything downstream (usage counting, over-limit check, DNR redirect rules, badge) already works on keys. `otherCustomUsage` is stored next to `otherUsage` and reset to empty when a response carries `otherUsage` without it. The block page reads `rulesCustomNames` from storage to name the category; it falls back to "this category".

## Web
`lib/family-categories.ts` holds CRUD, `mergeOverrideRows` (global rows, then the family's built-in or custom rows) and `OVERRIDE_COLUMNS`; every reader of `domain_categories` uses them. `categoryLabel(key, custom)` and `categoryColor(key)` label any key; custom categories share one neutral colour. Loaders return `custom` next to their data only when the family has some, so existing results keep their shape.

Moving a site out of a custom category into a built-in one updates the row and clears `custom_category_id` (an upsert of the old columns would keep it).

## Risks
- Old extensions do not enforce custom limits and count a custom site under its built-in category until they update. Blocks are unaffected.
- The weekly report now uses the family's overrides (it used the seed only); if they cannot be read it falls back to the built-in categories so the report still goes out.
