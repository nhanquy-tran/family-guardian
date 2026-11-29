## ADDED Requirements

### Requirement: Family settings updates name the family
`saveDigestSettings` and `saveWeeklyReportSetting` SHALL read the caller's `family_id` from `parents` (RLS-scoped) and filter the `families` update by `id = family_id`, because the API rejects an UPDATE without a WHERE clause. A read error or no parent row SHALL return `{ ok: false, error: "failed" }` without an update.

#### Scenario: Update is filtered by the caller's family
File: `apps/web/src/lib/digest/settings.test.ts`
- **GIVEN** a client whose `parents` read returns `family_id` `fam-1`
- **WHEN** a valid `saveDigestSettings`, and a valid `saveWeeklyReportSetting`, run
- **THEN** each `families` update is filtered by `id = "fam-1"` and the result is `{ ok: true }`

#### Scenario: No family means no update
File: `apps/web/src/lib/digest/settings.test.ts`
- **GIVEN** a client whose `parents` read returns no row, and in another run an error
- **WHEN** a valid `saveDigestSettings` and `saveWeeklyReportSetting` run
- **THEN** each result is `{ ok: false, error: "failed" }` and no update is sent
