# 0026. Family custom categories in new tables, sent in new optional contract fields

Date: 2026-12-01. Status: accepted (owner approved the design 2026-12-01, #239).

## Context
Parents want their own categories (for example "School videos") next to the 9 built-in ones, and want daily limits and category blocks on them. The built-in list is a fixed `CATEGORIES` constant, repeated in check constraints on `domain_categories.category`, `child_category_limits.category` and `block_rules.value`. Changing those constraints means dropping them, which needs the owner (`migration-approved`). Installed extensions parse the rules response with `z.enum(CATEGORIES)`: an unknown category in `limits`, `categoryOverrides` or `otherUsage.seconds` fails the parse and the device stops getting rules.

## Decision
- A custom category is a row in a new table `family_categories (id uuid, family_id, name)`: name 1 to 40 characters, trimmed, unique per family ignoring case, at most 30 per family. Its key everywhere in code is its uuid; built-in keys stay their names, so the two never collide.
- Existing check constraints stay. Custom data lives in additive places only:
  - `domain_categories.custom_category_id` (nullable, composite foreign key `(family_id, custom_category_id)` to `family_categories`, `on delete cascade`). A custom row stores `category = 'other'`, so old readers see a valid built-in value.
  - `child_custom_category_limits (child_id, category_id, minutes_per_day)` and `child_custom_category_blocks (child_id, category_id)`, both `on delete cascade` from the category, RLS limited to the parent's family on both the child and the category.
- Deleting a category is one `delete`: the cascades move its sites back to built-in (their family row is removed) and remove its limits and blocks in the same statement, so nothing is left half-deleted. Every cascaded row fires the existing rules-version triggers.
- Rules contract: new optional fields `customCategories [{id, name}]`, `customOverrides {domain: id}` and `customLimits [{id, minutesPerDay}]`; heartbeat and rules responses carry `otherCustomUsage {day, seconds: {id: n}}` next to `otherUsage`. Custom values never appear in `limits`, `categoryOverrides` or `otherUsage`. Old extensions drop the new fields (zod objects strip unknown keys), a test parses a new response with the old schema. Category blocks need no new field: they are already expanded into `domains` on the server.
- `otherUsage` no longer counts sites the family moved into a custom category; they are counted in `otherCustomUsage` only.
- Resolution: the family's custom and built-in overrides are one map (a domain has one family row), merged over the global rows; the most specific host wins, as before. `categoryKeyOf` in `@fg/shared` wraps `categorize` so its signature stays as it is.

## Consequences
- An old extension ignores custom categories: a site moved into a custom category falls back to its built-in category there, and limits on custom categories are not enforced until the extension updates (0.4.0). Category blocks on custom categories work on old extensions because they arrive as domains.
- Nothing new is collected from the child (ADR 0005): custom categories are parent data; the extension still sends domains and seconds only.
- Homework categories (focus score) stay built-in only for now.
