## ADDED Requirements

### Requirement: Family settings updates name the family
`saveDigestSettings` and `saveWeeklyReportSetting` SHALL read the caller's family id (RLS shows only their family) and update only that row with an `id` filter, because Supabase refuses an UPDATE without a WHERE clause. No family for the caller SHALL fail without an update.

#### Scenario: Every update filters by the caller's family id
File: `apps/web/src/lib/digest/settings.test.ts`
- **GIVEN** a client that refuses an update without a filter, like Supabase
- **WHEN** the digest settings and the weekly report setting are saved
- **THEN** both succeed, change only the caller's family and leave another family unchanged

#### Scenario: No family for the caller fails without an update
File: `apps/web/src/lib/digest/settings.test.ts`
- **WHEN** the caller has no family
- **THEN** both saves return `failed` and no update is sent
