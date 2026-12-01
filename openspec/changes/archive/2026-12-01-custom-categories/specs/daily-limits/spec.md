## ADDED Requirements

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
