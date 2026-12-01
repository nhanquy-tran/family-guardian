# recent-activity Specification

## Purpose
Parents see, right after signing in, when each child was last online and what they did in the last 24 hours.

## Requirements

### Requirement: Recent activity summary
`summarizeRecent` SHALL return per child the newest device heartbeat and its browser, whether one is within `ONLINE_THRESHOLD_MS`, the newest minute with usage, active seconds and top 5 sites (with category, family overrides applied) from timeline rows in the 24 hours before now, seconds per category, and blocked attempts per site in that window, most first.

#### Scenario: Window across midnight
File: `apps/web/src/lib/recent-activity.test.ts`
- **GIVEN** timezone `Asia/Ho_Chi_Minh`, now `2026-11-29T02:00:00Z` (09:00 local), timeline rows on `2026-11-28` at minute 540, 09:00 local (`roblox.com` 60 s), at minute 1320 (`vnexpress.net` 120 s), and on `2026-11-29` at minute 480 (`vnexpress.net` 60 s, `tiktok.com` 30 s), plus a row on `2026-11-28` at minute 539 (`roblox.com` 60 s)
- **WHEN** `summarizeRecent` runs
- **THEN** active seconds are 270, the row at 08:59 local is excluded, and the top sites are `vnexpress.net` 180 s `news`, `roblox.com` 60 s `games`, `tiktok.com` 30 s `social`
- **AND** the last browsing time is `2026-11-29T01:00:00Z`

#### Scenario: Last connection and active now
File: `apps/web/src/lib/recent-activity.test.ts`
- **GIVEN** devices Chrome last seen `2026-11-29T01:50:00Z` and Firefox last seen `2026-11-29T01:58:30Z`, now `2026-11-29T02:00:00Z`
- **WHEN** `summarizeRecent` runs
- **THEN** the last connection is Firefox at `2026-11-29T01:58:30Z` and active now is true
- **AND** with now `2026-11-29T02:10:00Z` active now is false, and with no devices the last connection is null

#### Scenario: Overrides and blocked attempts
File: `apps/web/src/lib/recent-activity.test.ts`
- **GIVEN** the override `vnexpress.net education` and block events `tiktok.com` twice and `roblox.com` once in the window, and `tiktok.com` once 25 hours before now
- **WHEN** `summarizeRecent` runs
- **THEN** `vnexpress.net` is `education` in the top sites and the category seconds
- **AND** blocked attempts are `tiktok.com` 2 then `roblox.com` 1

### Requirement: Recent activity loading
`loadRecentActivity(client, tz, now)` SHALL read children, devices, global then family `domain_categories`, `usage_timeline` for the local days of now minus 24 hours, now minus 12 hours and now, and `block_events` of the child's devices since now minus 24 hours, all with the session client and `.range()` pages, and return `{ status: "error" }` if any read fails.

#### Scenario: Reads both days and fails closed
File: `apps/web/src/lib/recent-activity.test.ts`
- **GIVEN** a fake client with one child and one device, now `2026-11-29T02:00:00Z`, timezone `Asia/Ho_Chi_Minh`
- **WHEN** `loadRecentActivity` runs
- **THEN** it calls `usage_timeline` for days `2026-11-29` and `2026-11-28`, reads `block_events` with `at` greater than `2026-11-28T02:00:00.000Z` for that device, and pages with `range`
- **AND** an error on any read gives `{ status: "error" }`

### Requirement: Overview shows the last 24 hours
The overview SHALL show, above the focus score, a "Last 24 hours" card per child: last connection as relative time, absolute `LocalTime` and browser; an "Active now" pill or "Not active"; active time; top sites with category and minutes; time per category; blocked attempts; an empty state; and links to usage and rules. A load failure shows a readable error.

#### Scenario: Card content
File: `apps/web/src/components/recent-activity-view.test.ts`
- **WHEN** the view renders Max with last connection Firefox 2 minutes ago, active now, 270 s active, top site `vnexpress.net` 180 s `news`, and blocked `tiktok.com` 2
- **THEN** the markup contains `Max`, `Last 24 hours`, `Firefox`, `2 min ago`, `Active now`, `vnexpress.net`, `News`, `tiktok.com` with `2`, and links to the child's usage and rules pages

#### Scenario: Empty and never connected
File: `apps/web/src/components/recent-activity-view.test.ts`
- **WHEN** the view renders a child with no usage, no blocks and no devices
- **THEN** the markup says `No browsing in the last 24 hours` and `Never connected`, and has no `Active now`

#### Scenario: Load failure
File: `apps/web/src/components/recent-activity-view.test.ts`
- **WHEN** the view renders with status `error`
- **THEN** the markup contains `Recent activity could not be loaded`

### Requirement: Overview heading
The overview SHALL head the page with today's date in the family timezone (`formatDayHeading`, for example `Monday 30 November`) and one status line from `onlineSummary`: the names of children active now, joined with commas and a final "and", followed by "is online now." or "are online now."; "No one is online right now." when none is; and no line when the family has no children.

#### Scenario: Overview status line
File: `apps/web/src/lib/recent-activity.test.ts`
- **GIVEN** children Max active, Leo not active and Mia active
- **WHEN** `onlineSummary` runs
- **THEN** it returns "Max and Mia are online now."
- **AND** Max alone active gives "Max is online now.", three active give "A, B and C are online now.", none active gives "No one is online right now." and no children gives null

#### Scenario: Overview date in the family timezone
File: `apps/web/src/lib/time/local-time.test.ts`
- **GIVEN** now `2026-11-29T20:30:00Z`
- **WHEN** `formatDayHeading` runs for `Asia/Ho_Chi_Minh` and for an invalid zone
- **THEN** it returns "Monday 30 November" and "Sunday 29 November" (UTC fallback)

### Requirement: Recent activity shows custom categories
`loadRecentActivity` SHALL read `family_categories` with `.range()` and the custom rows of `domain_categories`, and fail closed. A site in a custom category SHALL count under it in "By category" and its top-site pill SHALL show the name.

#### Scenario: Custom category on the overview
File: `apps/web/src/lib/recent-activity.test.ts`, `apps/web/src/components/recent-activity-view.test.ts`
- **GIVEN** vnexpress.net in the custom category "Reading" with 180 s and social 90 s
- **WHEN** the card renders
- **THEN** the pill and By category show "Reading" (before Social), news has 0 s, and the id never appears
