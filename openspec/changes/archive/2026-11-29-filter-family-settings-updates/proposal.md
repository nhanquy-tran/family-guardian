Depends on: none
Touches: digest-emails

# Family settings updates name the family

## Why
Saving the digest settings and the weekly-report toggle always fails. Both update `families` with no filter and rely on RLS to pick the caller's row, but Supabase preloads `pg_safeupdate` for the API role, which rejects an UPDATE without a WHERE clause. PGlite does not load it, so the unit and DB tests passed. Found by the e2e write flows (#220). Issue #228.

## What changes
- `saveDigestSettings` and `saveWeeklyReportSetting` first read the caller's `family_id` from `parents` (RLS-scoped) and filter the update by `id`.
- No parent row, or a read error, returns `{ ok: false, error: "failed" }` without an update.

## Out of scope
- `captureFamilyTimezone` already filters (`timezone_known = false`); no change.
- No schema or RLS change.
