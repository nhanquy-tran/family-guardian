## ADDED Requirements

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
