# daily-limits Specification

## Purpose
Parents set a daily time limit in minutes per category for each child; the limits are stored under family-scoped RLS, bump the child's rules version and reach devices through the rules API together with the family timezone.

## Requirements

### Requirement: Limits are stored per child and category
The database SHALL have `child_category_limits (child_id, category, minutes_per_day)` with primary key `(child_id, category)`, `category` one of the 9 categories, `minutes_per_day` an integer from 5 to 1440, and rows deleted when the child is deleted. The table SHALL have RLS limiting parents to their own family's children. Insert, update and delete SHALL bump the child's `rules_version` through the existing `bump_rules_version()` trigger function.

#### Scenario: Value constraints
File: `supabase/tests/daily-limits.test.ts`
- **WHEN** the service role inserts limits with minutes `4`, `1441`, category `music`, and a second row for the same `(child_id, category)`
- **THEN** each insert fails (check or unique violation)
- **AND** minutes `5` and `1440` for `games` and `news` succeed

#### Scenario: Cascade on child delete
File: `supabase/tests/daily-limits.test.ts`
- **GIVEN** a child with two limits
- **WHEN** the child is deleted
- **THEN** no limit rows remain for that child

#### Scenario: Parent sees and writes only own family
File: `supabase/tests/daily-limits.test.ts`
- **GIVEN** limits for family B's child
- **WHEN** parent A selects, updates, deletes and inserts limits for family B's child
- **THEN** the select returns no rows, update and delete affect zero rows, and the insert fails with an RLS violation
- **AND** parent A can insert, update and delete limits for their own child

#### Scenario: Changes bump rules_version
File: `supabase/tests/daily-limits.test.ts`
- **GIVEN** a child with `rules_version` `0`
- **WHEN** a limit is inserted, then updated, then deleted
- **THEN** `rules_version` is `1` after the insert, `3` after the update (the shared trigger bumps the old and the new child) and `4` after the delete
- **AND** another child's `rules_version` is unchanged

### Requirement: Timezone change reaches devices
The migration SHALL add an `after update of timezone on public.families` trigger that bumps `rules_version` of every child of the family when `old.timezone is distinct from new.timezone`, so devices refetch the rules and reset limits at the right midnight.

#### Scenario: Timezone change bumps the family's children
File: `supabase/tests/daily-limits.test.ts`
- **GIVEN** two children of family A at `rules_version` `0` and a child of family B
- **WHEN** family A's timezone changes from `UTC` to `Asia/Tokyo`, then is saved unchanged
- **THEN** both A children are at `1` after each step and B's child stays at `0`

### Requirement: Limits are validated and saved fail-closed
`saveDailyLimits(client, childId, values)` SHALL take a map of category to raw input (trimmed first; empty after trimming = no limit), reject the whole save before any write on an unknown category or a trimmed value that does not match `^\d+$` or is not from 5 to 1440, and otherwise upsert the set values and delete the cleared ones. Any store error SHALL return `{ ok: false, error: "failed" }`. `listDailyLimits` SHALL return limits in category order, or a failed result on error.

#### Scenario: Valid values are upserted
File: `apps/web/src/lib/daily-limits.test.ts`
- **WHEN** `saveDailyLimits(client, childId, { games: "60", entertainment: " 90 ", news: "" })` is called
- **THEN** the fake client receives one upsert into `child_category_limits` with `[{ child_id, category: "games", minutes_per_day: 60 }, { child_id, category: "entertainment", minutes_per_day: 90 }]` and conflict target `child_id,category`
- **AND** one delete filtered by `child_id = childId` and `category in ("news")`
- **AND** the result is `{ ok: true }`

#### Scenario: Invalid minutes write nothing
File: `apps/web/src/lib/daily-limits.test.ts`
- **WHEN** `saveDailyLimits` is called with `games` set to `"4"`, `"1441"`, `"abc"`, `"1.5"` and `"-10"` (one call each), with one valid value in the same map
- **THEN** each result is `{ ok: false, error: "invalid_minutes" }` and the fake client receives no upsert and no delete

#### Scenario: Unknown category writes nothing
File: `apps/web/src/lib/daily-limits.test.ts`
- **WHEN** `saveDailyLimits(client, childId, { music: "30" })` is called
- **THEN** the result is `{ ok: false, error: "invalid_category" }` and nothing is written

#### Scenario: All empty clears the limits
File: `apps/web/src/lib/daily-limits.test.ts`
- **GIVEN** the fake client finds the child
- **WHEN** `saveDailyLimits` is called with every category set to `""`
- **THEN** no upsert is made, one delete covers all 9 categories, and the result is `{ ok: true }`

#### Scenario: Store failure returns an error code
File: `apps/web/src/lib/daily-limits.test.ts`
- **GIVEN** the fake client returns an error on upsert, then on delete, then throws
- **WHEN** `saveDailyLimits` is called with valid values (one run each)
- **THEN** each result is `{ ok: false, error: "failed" }` and none throws

#### Scenario: List in category order
File: `apps/web/src/lib/daily-limits.test.ts`
- **GIVEN** the fake client returns limits `news 30`, `games 60`, `education 120`
- **WHEN** `listDailyLimits(client, childId)` is called
- **THEN** it filters by `child_id = childId` and returns them in the order `education`, `games`, `news` with `minutesPerDay` values

#### Scenario: List failure is not an empty list
File: `apps/web/src/lib/daily-limits.test.ts`
- **GIVEN** the fake client returns an error, and in another run throws
- **WHEN** `listDailyLimits` is called
- **THEN** the result is `{ ok: false, error: "failed" }`

### Requirement: Clearing limits checks the child is visible
When `saveDailyLimits` sets no value, it SHALL first read the child by id (RLS-scoped) and return `{ ok: false, error: "not_found" }` without writing when the child is not visible, because a delete that matches no limit is a normal success. The daily-limits card SHALL show "This child was not found. Reload the page and try again." for `not_found`.

#### Scenario: Clearing limits of a child the parent cannot see
File: `apps/web/src/lib/daily-limits.test.ts`
- **GIVEN** the fake client's `children` read returns no row
- **WHEN** `saveDailyLimits` is called with every category set to `""`
- **THEN** the result is `{ ok: false, error: "not_found" }` and no delete is made
- **AND** `DailyLimitsCard` with `error="not_found"` shows "This child was not found. Reload the page and try again."

### Requirement: Daily limits card on the rules page
The rules page SHALL render a "Daily limits" card (`DailyLimitsCard`) with one minutes input per category (all 9, in list order), prefilled with the saved value or empty, a save button submitting to a server action, and a readable message for an error code. The card SHALL use only the classes exported by `ui.ts`. The server action SHALL read the `limit_<category>` fields, call `saveDailyLimits` with the session client, and on any error redirect with the error code instead of saving.

#### Scenario: Inputs for every category
File: `apps/web/src/components/daily-limits-card.test.ts`
- **WHEN** `DailyLimitsCard` renders with limits `games 60`
- **THEN** the markup contains `Daily limits`, 9 number inputs named `limit_<category>` with `min="5"` and `max="1440"`, the `games` input has value `60` and the other 8 have no value, and a hidden `childId` input

#### Scenario: Error messages
File: `apps/web/src/components/daily-limits-card.test.ts`
- **WHEN** `DailyLimitsCard` renders with error `invalid_minutes` and, in another run, `failed`
- **THEN** the markup has an alert mentioning `5` and `1440`, and an alert saying the limits could not be loaded or saved

#### Scenario: Only ui.ts styles
File: `apps/web/src/components/daily-limits-card.test.ts`
- **WHEN** `DailyLimitsCard` renders
- **THEN** the markup contains the `card` and `buttonPrimary` class strings from `ui.ts` and no raw palette class (`bg-blue-`, `text-gray-`, hex colour)

### Requirement: Rules contract carries limits and timezone
`RulesResponse` SHALL accept `limits` (an array of at most 9 `{ category, minutesPerDay }` with a known category and an integer from 5 to 1440, default `[]`), an optional non-empty `timezone` string of at most 64 characters, and `categoryOverrides` (domain of at most 253 characters → known category, at most `MAX_RULE_DOMAINS` entries, default `{}`). `limits` SHALL NOT contain the same category twice. A body without the new fields SHALL still parse, and unknown fields SHALL be stripped.

#### Scenario: New fields parse and are bounded
File: `packages/shared/src/contracts.test.ts`
- **WHEN** `RulesResponse` parses a body with `limits: [{ category: "games", minutesPerDay: 60 }]` and `timezone: "Asia/Ho_Chi_Minh"`
- **THEN** it parses unchanged
- **AND** a limit with category `music`, with `minutesPerDay` `4`, `1441` or `1.5`, an empty `timezone`, a 65-character `timezone`, and 10 limits each fail to parse

#### Scenario: Duplicate categories rejected
File: `packages/shared/src/contracts.test.ts`
- **WHEN** `RulesResponse` parses `limits` with `games 60` twice
- **THEN** it fails to parse

#### Scenario: Older body still parses
File: `packages/shared/src/contracts.test.ts`
- **WHEN** `RulesResponse` parses `{ rulesVersion: 1, domains: [], truncated: false }`
- **THEN** it parses with `limits` equal to `[]`, `categoryOverrides` equal to `{}` and no `timezone`

#### Scenario: Category overrides are bounded
File: `packages/shared/src/contracts.test.ts`
- **WHEN** `RulesResponse` parses `categoryOverrides: { "youtube.com": "education" }`, then a map with category `music`, a map with a 254-character key, and a map with 5001 entries
- **THEN** the first parses unchanged and the other three fail to parse

### Requirement: Rules store reads limits and timezone
The Supabase rules store SHALL return the family's `timezone` from `findChild` and the child's limits from `listLimits(childId)`, and SHALL throw on a database error so the endpoint fails closed.

#### Scenario: Store maps rows
File: `apps/web/src/lib/device/supabase-store.test.ts`
- **GIVEN** a fake client returning a device row whose child has `family_id`, `rules_version` `3` and family timezone `Asia/Ho_Chi_Minh`, and limit rows `{ category: "games", minutes_per_day: 60 }`
- **WHEN** `findChild` and `listLimits` are called
- **THEN** they return `timezone: "Asia/Ho_Chi_Minh"` and `[{ category: "games", minutesPerDay: 60 }]`, and `listLimits` filters by `child_id`

### Requirement: Rules API returns the merged category overrides
`GET /api/device/rules` SHALL return `categoryOverrides` as the merged global and family `domain_categories` map already built for `expandBlockRules` (family rows win), so devices categorize like the dashboard. When capping at `MAX_RULE_DOMAINS`, family rows SHALL come first. The existing `listCategoryOverrides` SHALL be reused; no new store method is added. This adds the field to the site-blocking "Rules API for devices" response.

#### Scenario: Merged rows, family wins, capped
File: `apps/web/src/lib/device/rules-endpoint.test.ts`
- **GIVEN** a fake store with global rows `youtube.com entertainment`, `kidgame.com games` and family rows `youtube.com education`, `roblox.com games`
- **WHEN** `handleRules` runs
- **THEN** `categoryOverrides` is `{ "youtube.com": "education", "roblox.com": "games", "kidgame.com": "games" }`
- **AND** with 5001 merged rows `categoryOverrides` has 5000 entries and the family rows are among them

### Requirement: Today's limit usage is summarised per child
`summarizeLimits` SHALL return one row per daily limit, in category list order, with the limit in minutes, the seconds used today in that category (domains categorised with the family's overrides) and `reached` when the used seconds are at least the limit times 60.

#### Scenario: Usage counted per limited category
File: `apps/web/src/lib/today-limits.test.ts`
- **WHEN** `summarizeLimits` gets limits games 60 and social 30, usage roblox.com 1320 s, youtube.com 600 s and example.com 1800 s with an override example.com → social
- **THEN** it returns games 1320 s not reached and social 1800 s reached, in that order, and no row for entertainment

### Requirement: Today's limit usage is read on the family's day
`loadTodayLimits` SHALL read the children, `child_category_limits`, `domain_categories` and, for each child with a limit, `usage_by_day` for 1 day, with the parent's session client, on the family's timezone (the page's timezone when the family has none). Every list read SHALL be paged with `.range()`. Any failed read SHALL return `{ status: "error" }` and no partial data.

#### Scenario: Family timezone and paged reads
File: `apps/web/src/lib/today-limits.test.ts`
- **WHEN** `loadTodayLimits` runs for a family with timezone `Asia/Ho_Chi_Minh`, a child with a games limit and a child with nothing set
- **THEN** `usage_by_day` is called once, for the child with the limit, with `tz` `Asia/Ho_Chi_Minh` and `days` 1, every list read uses `.range()`, and the child with nothing set has no rows

#### Scenario: A failed read fails closed
File: `apps/web/src/lib/today-limits.test.ts`
- **WHEN** the read of `child_category_limits`, `domain_categories` or `usage_by_day` fails
- **THEN** `loadTodayLimits` returns `{ status: "error" }`

### Requirement: Today's limits card on the overview
The overview SHALL render a "Today's limits" card per child (`TodayLimitsView`): the child's name, a headline (`Within limits`, `<Category> limit reached`, `<N> limits reached` or `No daily limits`), one row per limit with the category, `X of Y min` and a bar in the category colour, the allowed hours when set, and a link to the child's Rules & limits page. On `{ status: "error" }` it SHALL show an alert `Could not load today's limits.` and the rest of the overview SHALL still render.

#### Scenario: Rows and headline
File: `apps/web/src/components/today-limits-view.test.ts`
- **WHEN** a child has games 22 of 60 min and social 30 of 30 min, and allowed hours 07:00 to 21:30
- **THEN** the markup shows `Today's limits`, the name, `Social limit reached`, `22 of 60 min`, `30 of 30 min`, `07:00 to 21:30` and a link to `/dashboard/children/<id>/rules`

#### Scenario: No limits and within limits
File: `apps/web/src/components/today-limits-view.test.ts`
- **WHEN** one child has no limits and another has a limit not reached
- **THEN** the first card says `No daily limits` with a link to set them, and the second says `Within limits`

#### Scenario: Failure keeps the overview
File: `apps/web/src/app/dashboard/pages.test.tsx`
- **WHEN** the limits read fails on the overview
- **THEN** the page shows `Could not load today's limits.` and still shows the Overview heading

### Requirement: Daily limits on custom categories
`child_custom_category_limits (child_id, category_id, minutes_per_day 5..1440)` SHALL hold a child's limits on custom categories, with RLS requiring both the child and the category in the parent's family. `saveDailyLimits` SHALL accept custom ids as keys and write them to that table (upsert on `child_id,category_id`, delete on clear), touching it only when the form has custom keys. `listDailyLimits` SHALL return the built-in limits then the custom ones, and fail closed.

#### Scenario: Save and list
File: `apps/web/src/lib/daily-limits.test.ts`
- **WHEN** a parent saves games 60, a custom category 30 and another custom category empty
- **THEN** the custom upsert is `[{ child_id, category_id, minutes_per_day: 30 }]`, the other id is deleted from the custom table, and no custom id reaches `child_category_limits`

#### Scenario: Form and storage
File: `apps/web/src/app/dashboard/children/[childId]/rules/actions.test.ts`, `supabase/tests/custom-categories.test.ts`
- **WHEN** the form has `limit_<id>` and `limit_bogus`, and a parent of another family inserts a limit for this child or category
- **THEN** only the id is saved, and the foreign insert fails

### Requirement: Today's limits show custom categories
`loadTodayLimits` SHALL also read `child_custom_category_limits` and `family_categories` with `.range()` and fail closed on either; `summarizeLimits` SHALL count usage with the family's custom overrides and return custom rows after the built-in ones. The card SHALL name a custom category ("School videos limit reached").

#### Scenario: Custom row
File: `apps/web/src/lib/today-limits.test.ts`, `apps/web/src/components/today-limits-view.test.ts`
- **GIVEN** youtube.com in a custom category with a 30 min limit and 1200 s of use, and an entertainment limit
- **WHEN** today's limits are summarised and shown
- **THEN** entertainment comes first without youtube.com's time, the custom row has 1200 s, and a reached custom limit reads with its name
