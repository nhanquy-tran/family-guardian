# usage-dashboard Specification

## Purpose
Show parents a child's usage for today and the last 7 days (total time, top sites, categories, minute timeline) in the parent's timezone, aggregated in SQL so no data is cut off by row limits.

## Requirements

### Requirement: Local day boundaries

The system SHALL compute day boundaries and the local day of a minute in a given IANA timezone, including daylight-saving days. Tests live in `packages/shared/src/usage-summary.test.ts`.

#### Scenario: Day range in a fixed offset zone
- **GIVEN** day `2026-03-10` and timezone `Asia/Ho_Chi_Minh` (UTC+7)
- **WHEN** `dayRangeUtc` is called
- **THEN** it returns start `2026-03-09T17:00:00.000Z` and end `2026-03-10T17:00:00.000Z`

#### Scenario: Daylight-saving day is 23 hours
- **GIVEN** day `2026-03-08` and timezone `America/New_York`
- **WHEN** `dayRangeUtc` is called
- **THEN** end minus start is 23 hours

#### Scenario: Late UTC minute belongs to next local day
- **GIVEN** minute `2026-03-10T18:30:00Z` and timezone `Asia/Ho_Chi_Minh`
- **WHEN** `localDay` is called
- **THEN** it returns `2026-03-11`

### Requirement: Today overview

`summarizeDay` SHALL take the aggregated rows and return total seconds, the top 10 domains by seconds with their share of the total (whole percent), and seconds per category using `categorize`. Tests live in `packages/shared/src/usage-summary.test.ts`.

#### Scenario: Totals and categories
- **GIVEN** 600 s on `youtube.com` and 300 s on `khanacademy.org`
- **WHEN** `summarizeDay` is called
- **THEN** totalSeconds is 900, byCategory.entertainment is 600, byCategory.education is 300, and top sites are youtube.com 67 % then khanacademy.org 33 %

#### Scenario: Only ten sites
- **GIVEN** entries for 12 distinct domains
- **WHEN** `summarizeDay` is called
- **THEN** topSites has 10 entries ordered by seconds descending

#### Scenario: Empty day
- **GIVEN** no entries
- **WHEN** `summarizeDay` is called
- **THEN** totalSeconds is 0, topSites is empty and every category is 0

### Requirement: Week view

`summarizeWeek` SHALL return the 7 local days ending at the given day (oldest first), each with seconds per category, plus the top 10 sites over the whole week. Tests live in `packages/shared/src/usage-summary.test.ts`.

#### Scenario: Seven days with gaps
- **GIVEN** entries on only two of the last seven days
- **WHEN** `summarizeWeek` is called
- **THEN** it returns 7 days in ascending date order and the other five have totalSeconds 0

#### Scenario: Days split by timezone
- **GIVEN** a minute at `2026-03-10T18:30:00Z` and timezone `Asia/Ho_Chi_Minh`
- **WHEN** `summarizeWeek` is called with last day `2026-03-11`
- **THEN** its seconds are counted on `2026-03-11`

#### Scenario: Week top sites
- **GIVEN** `youtube.com` appears on three days
- **WHEN** `summarizeWeek` is called
- **THEN** weekly topSites sums its seconds across the days

### Requirement: Day timeline

`buildTimeline` SHALL return, for each minute of the local day that has usage, the minute of day (0–1439 in the timezone) and the category with the most seconds in that minute (ties resolved by `CATEGORIES` order). Tests live in `packages/shared/src/usage-summary.test.ts`.

#### Scenario: Dominant category per minute
- **GIVEN** one minute row with domains `youtube.com` (40 s) and `khanacademy.org` (20 s)
- **WHEN** `buildTimeline` is called
- **THEN** that minute is `entertainment`

#### Scenario: Minute of day is local
- **GIVEN** minute `2026-03-10T01:05:00Z` and timezone `Asia/Ho_Chi_Minh`
- **WHEN** `buildTimeline` is called for `2026-03-10`
- **THEN** the slot has minuteOfDay 485 (08:05)

### Requirement: Timezone parameter

The page SHALL use the `tz` query parameter as the parent's timezone and SHALL fall back to `UTC` when it is missing or not a valid IANA name. The timezone SHALL NOT be stored or logged. Tests live in `packages/shared/src/usage-summary.test.ts`.

#### Scenario: Valid timezone
- **GIVEN** `tz=Asia/Ho_Chi_Minh`
- **WHEN** `resolveTimezone` is called
- **THEN** it returns `Asia/Ho_Chi_Minh`

#### Scenario: Invalid or missing timezone
- **GIVEN** `tz=Mars/Base` or no value
- **WHEN** `resolveTimezone` is called
- **THEN** it returns `UTC`

### Requirement: Database aggregation

The system SHALL aggregate usage in SQL functions `usage_by_day(child_id, tz, days)` and `usage_timeline(child_id, tz, day)` in a new migration. Both SHALL be `security invoker` with `set search_path = ''`, so RLS applies, SHALL validate `tz` against `pg_timezone_names`, and SHALL not be executable by `anon`. Tests live in `supabase/tests/usage.test.ts` (PGlite harness).

#### Scenario: Week with more than 1000 rows sums correctly
- **GIVEN** a child with 2500 `usage_minutes` rows over 7 local days across several domains
- **WHEN** a parent of that family calls `usage_by_day(child, 'UTC', 7)`
- **THEN** the sum of `seconds` equals the sum of the inserted seconds and no domain total is missing

#### Scenario: Days split by timezone in SQL
- **GIVEN** a minute at `2026-03-10T18:30:00Z`
- **WHEN** `usage_by_day` is called with `Asia/Ho_Chi_Minh`
- **THEN** the seconds are on day `2026-03-11`

#### Scenario: Timeline returns one row per minute
- **GIVEN** 1440 minutes of data on one day, two domains in some minutes
- **WHEN** `usage_timeline` is called for that day
- **THEN** it returns 1440 rows with `minute_of_day` 0 to 1439 and the domain and seconds arrays of each minute

#### Scenario: Other family's child
- **GIVEN** a child of another family
- **WHEN** a parent calls either function with that child id
- **THEN** zero rows are returned

#### Scenario: Invalid timezone
- **GIVEN** `tz` is `Mars/Base`
- **WHEN** either function is called
- **THEN** it raises `invalid_timezone`

#### Scenario: Days out of range
- **GIVEN** `days` is 0 or 32
- **WHEN** `usage_by_day` is called
- **THEN** it raises an error

#### Scenario: Anonymous caller
- **GIVEN** the `anon` role
- **WHEN** either function is called
- **THEN** permission is denied

### Requirement: Usage data loading and access

The page `/dashboard/usage/[childId]` SHALL load usage only through the signed-in parent's session client (RLS) and the SQL functions, SHALL read in explicit ranges until a short page, and SHALL show an error instead of partial numbers if any data call fails. Tests live in `apps/web/src/lib/usage.test.ts`.

#### Scenario: Child of another family
- **GIVEN** a child id that RLS does not return for the parent
- **WHEN** the usage data is requested
- **THEN** the result is "not found" and no function is called

#### Scenario: More than 1000 rows
- **GIVEN** the client returns 1000 rows then 250 rows for ranges 0-999 and 1000-1999
- **WHEN** `loadUsage` is called
- **THEN** all 1250 entries are returned

#### Scenario: Child lookup failure
- **GIVEN** the child select returns an error
- **WHEN** `loadUsage` is called
- **THEN** it returns an error result (not "not found") and no function is called

#### Scenario: Aggregation call failure
- **GIVEN** the `usage_by_day` or `usage_timeline` call returns an error
- **WHEN** `loadUsage` is called
- **THEN** it returns an error result with no entries

#### Scenario: Failure on a later page
- **GIVEN** the first page returns 1000 rows and the second page returns an error
- **WHEN** `loadUsage` is called
- **THEN** it returns an error result and none of the first page's rows

#### Scenario: Error state shown
- **GIVEN** an error result
- **WHEN** the page renders
- **THEN** it shows "Could not load usage. Try again." and no totals, sites, bars or strip

#### Scenario: Unauthenticated parent
- **GIVEN** no session
- **WHEN** the page is requested
- **THEN** the parent is redirected to `/login` by the existing dashboard layout guard (checked manually; no new code)

### Requirement: Presentation

Today SHALL show total active time, top sites with time and share, time per category and the minute strip. Week SHALL show a stacked bar per day by category and the top sites. Every colour SHALL have a text label. The layout SHALL work at 375 px width without horizontal scrolling. Tests live in `apps/web/src/lib/usage.test.ts`.

#### Scenario: Duration formatting
- **GIVEN** 3900 s and 420 s
- **WHEN** `formatDuration` is called
- **THEN** it returns `1 h 05 min` and `7 min`

#### Scenario: Bar segments
- **GIVEN** a day with 600 s entertainment and 300 s education, and a week maximum of 1800 s
- **WHEN** `barSegments` is called
- **THEN** the widths are 33.3 % and 16.7 % of the bar, in `CATEGORIES` order

#### Scenario: Phone layout (manual check)
- **GIVEN** the preview deployment and a viewport of 375 px
- **WHEN** the Today and Week views are opened
- **THEN** there is no horizontal scrollbar and all labels are readable; the PR records this check

### Requirement: Change category from top sites
Every site in the usage page's "Top sites" lists (Today and Week) SHALL show its current category (family overrides applied, capitalised) and a "Change category" link to `/dashboard/categories?domain=<encoded domain>`, a plain anchor that works without JavaScript.

#### Scenario: Top sites link to the categories form
File: `apps/web/src/components/usage-change-category.test.ts`
- **GIVEN** a usage result whose top sites are `youtube.com` and `docs.google.com`
- **WHEN** `UsageView` renders the Today view and the Week view
- **THEN** each markup contains `<a` elements with text `Change category` and `href` `/dashboard/categories?domain=youtube.com` and `/dashboard/categories?domain=docs.google.com`

#### Scenario: Top sites show their category
File: `apps/web/src/components/usage-change-category.test.ts`
- **GIVEN** a usage result with top site `youtube.com` and the override `youtube.com education`
- **WHEN** `UsageView` renders the Today view
- **THEN** the `youtube.com` row contains `Education`

#### Scenario: No sites, no links
File: `apps/web/src/components/usage-change-category.test.ts`
- **WHEN** `UsageView` renders a day with no top sites
- **THEN** the markup contains `No activity yet.` and no `Change category`

### Requirement: Usage categories use family overrides
`summarizeDay`, `summarizeWeek` and `buildTimeline` SHALL accept an optional overrides map passed to `categorize`. The usage page SHALL load `domain_categories` with the session client (global rows first, family rows win) and pass it. If loading fails, the page SHALL show the usage error, not seed-only categories. The focus score uses homework domains, not categories, so overrides do not affect it.

#### Scenario: Override changes the category breakdown
File: `packages/shared/src/usage-summary.test.ts`
- **WHEN** `summarizeDay([{ domain: "youtube.com", seconds: 600 }], { "youtube.com": "education" })` is called
- **THEN** `byCategory.education` is 600 and `byCategory.entertainment` is 0

#### Scenario: Overrides query failure shows the usage error
File: `apps/web/src/lib/usage.test.ts`
- **GIVEN** the fake client's `domain_categories` query returns an error
- **WHEN** `loadUsage` is called
- **THEN** the result is `{ status: "error" }` and no usage data is returned

#### Scenario: Top sites row wraps at 375 px
File: `apps/web/src/components/usage-change-category.test.ts`
- **WHEN** `UsageView` renders top sites
- **THEN** each top-site row has the `flex-wrap` class and the source has no `w-[`, `min-w-[` or `whitespace-nowrap`

### Requirement: Usage shows custom categories
`loadUsage` SHALL resolve the family's custom rows and return the family's categories (failing closed on either read). The today and week views SHALL show custom categories by name in the legend, bars, timeline and top-site pills, after the built-in ones, in the neutral colour.

#### Scenario: Custom category in the views
File: `apps/web/src/lib/usage.test.ts`
- **GIVEN** youtube.com in "School videos" with 600 s today
- **WHEN** the today and week views render
- **THEN** both show "School videos", not "Entertainment", and never the id

#### Scenario: Read failure
File: `apps/web/src/lib/usage.test.ts`
- **WHEN** reading the family's categories fails
- **THEN** the page shows the usage error

### Requirement: Active time is explained
`ACTIVE_TIME_NOTE` SHALL say that a minute counts only when a website is open in the browser window in front and the keyboard or mouse was used in the last 60 seconds, and that reading without touching the computer, other apps and PDF files saved on the computer are not counted. It SHALL be shown under the overview's activity cards (when there is a child), on the usage page for today and the week, and in the daily digest and the weekly report (text and HTML).

#### Scenario: Wording
File: `apps/web/src/components/active-time-note.test.ts`
- **WHEN** the note is read
- **THEN** it contains `keyboard or mouse`, `60 seconds`, `browser window in front`, `other apps`, `PDF` and `saved on the computer`

#### Scenario: On the dashboard
File: `apps/web/src/components/active-time-note.test.ts`
- **WHEN** the overview cards render with one child, with none and with an error, and the usage page renders today and the week
- **THEN** the note is under the cards only with a child, and on both usage views

#### Scenario: In the e-mails
File: `apps/web/src/lib/digest/content.test.ts`, `apps/web/src/lib/digest/weekly-report.test.ts`
- **WHEN** the daily digest and the weekly report are built
- **THEN** both the text and the HTML contain the note
