# digest-emails Specification

## Purpose
Send each family one digest e-mail per period (daily or weekly) with offline incidents and usage, instead of one e-mail per offline incident.

Test files:
- `supabase/tests/digest-emails.test.ts`: migration on the PGlite harness (stubs for `vault.decrypted_secrets` and `net.http_post`).
- `apps/web/src/lib/digest/schedule.test.ts`: `latestDuePeriod`.
- `apps/web/src/lib/digest/settings.test.ts`: `saveDigestSettings` and `captureFamilyTimezone` with a fake client.
- `apps/web/src/lib/digest/content.test.ts`: `buildDigest` with a fake data source.
- `apps/web/src/lib/digest/send.test.ts`: `handleDigestSend` with a fake store and mailer. Valid auth is `Bearer s3cret`.
- `apps/web/src/lib/alerts/offline.test.ts`: `handleOfflineAlerts` with a fake store.

## Requirements

### Requirement: Digest settings storage
Each family SHALL have `timezone` (default `UTC`), `timezone_known` (default false), `digest_frequency` (`daily` or `weekly`, default `daily`) and `digest_hour` (0 to 23, default 8). `digest_runs` SHALL be readable and writable by the service role only and keyed by `(family_id, frequency, period_start)`.

#### Scenario: Defaults and checks
- **GIVEN** the migration is applied and a new family is created
- **WHEN** its row is read, then updated with frequency `monthly`, then hour `24`
- **THEN** it has `UTC`, `false`, `daily`, `8`, and both updates are rejected by check constraints

#### Scenario: Parents edit only their own family
- **GIVEN** parents of families A and B
- **WHEN** parent A updates `digest_hour` of family A, then tries family B, then reads `digest_runs`
- **THEN** the first succeeds, the second changes no row, the third is denied

#### Scenario: One claim per family, frequency and period
- **GIVEN** a `digest_runs` row for (family, `daily`, `2026-11-09`)
- **WHEN** the same key is inserted again, then (family, `weekly`, `2026-11-09`)
- **THEN** the first is rejected by the primary key and the second succeeds

### Requirement: Save digest settings
`saveDigestSettings({ frequency, hour, timezone })` SHALL accept `daily` or `weekly`, an integer hour 0 to 23 and an IANA timezone, update the caller's family and set `timezone_known` to true. `captureFamilyTimezone(tz)` SHALL set the timezone only while `timezone_known` is false.

#### Scenario: Valid save
- **GIVEN** a family on defaults
- **WHEN** a parent saves `weekly`, hour `6`, timezone `Europe/Zurich`
- **THEN** the update carries exactly those values with `timezone_known` true and the result is `{ ok: true }`

#### Scenario: Invalid input or failed update
- **GIVEN** any family, and a client whose update errors or changes zero rows
- **WHEN** saving with frequency `monthly`, hour `24`, `-1`, `8.5`, `"8"`, or timezone `Not/AZone`; and a valid save against the failing client
- **THEN** the invalid saves return `{ ok: false, error: "invalid" }` with no update sent, and the failing client returns `{ ok: false, error: "failed" }`

#### Scenario: First visit captures the timezone once
- **GIVEN** a family with `timezone_known` false, then one with true and `Asia/Tokyo`
- **WHEN** `captureFamilyTimezone("Europe/Zurich")` runs for each
- **THEN** the first is updated to `Europe/Zurich` with `timezone_known` true and the second is not updated

### Requirement: Due period
`latestDuePeriod(family, now)` SHALL return the period of the latest send moment at or before `now`: for daily the local day before the send moment, for weekly the Monday to Sunday before it, where the send moment is local `digest_hour:00` (daily: every day; weekly: Mondays) in the family timezone. It SHALL return `null` if the family was created after that send moment. An invalid stored timezone SHALL be treated as `UTC`.

#### Scenario: Daily around the send time
- **GIVEN** a daily family, hour 8, `UTC`
- **WHEN** now is `2026-11-18T08:00:00Z`, and `2026-11-18T07:59:00Z`
- **THEN** the periods start on `2026-11-17` and `2026-11-16`, each one local day long

#### Scenario: Weekly and catch-up
- **GIVEN** a weekly family, hour 8, `UTC`
- **WHEN** now is Monday `2026-11-16T08:00:00Z`, Wednesday `2026-11-18T12:00:00Z`, and Monday `2026-11-16T07:59:00Z`
- **THEN** the first two give the period Monday `2026-11-09` to Sunday `2026-11-15` and the third gives the week starting `2026-11-02`

#### Scenario: Timezone offset
- **GIVEN** a daily family, hour 8, `Asia/Tokyo` (UTC+9)
- **WHEN** now is `2026-11-17T23:00:00Z` (08:00 on the 18th in Tokyo)
- **THEN** the period is the Tokyo day `2026-11-17`, from `2026-11-16T15:00:00Z` to `2026-11-17T15:00:00Z`

#### Scenario: Invalid timezone and new family
- **GIVEN** a family with timezone `Bad/Zone`, and another created at `2026-11-18T09:00:00Z`, both daily with hour 8
- **WHEN** `latestDuePeriod` runs at `2026-11-18T09:30:00Z`
- **THEN** the first is computed as `UTC` and the second returns `null`

### Requirement: Digest content
For each child of the family the digest SHALL list offline incidents that started in the period (browser and OS, from, to or "still offline", family timezone), a `Site access off:` block for lost-site-access incidents of the period (none, no block), total active time, the top 3 domains, and the focus score (`computeFocusScore` with `homeworkDomainsFor`), then the dashboard link. Plain text, no URL but the dashboard link.

#### Scenario: Full child section
- **GIVEN** child "Mia" with an incident from `11:40` to `12:10` on Edge and Windows, usage of 5 domains, homework settings, timezone `UTC`
- **WHEN** `buildDigest` runs for a daily period
- **THEN** the text names `Mia`, `Edge`, `Windows`, `11:40` and `12:10`, shows total time, exactly the 3 domains with the most seconds in order, a focus score and `APP_URL/dashboard`

#### Scenario: Empty and partial cases
- **GIVEN** an incident with null `resolved_at`; a child with no incidents and no usage; a child without homework categories or domains
- **WHEN** `buildDigest` runs
- **THEN** the first shows "still offline", the second "No offline incidents" and "No activity" without a score, and the third says the focus score is not available and where to choose homework sites

#### Scenario: Weekly period
- **GIVEN** usage spread over 7 days
- **WHEN** `buildDigest` runs for a weekly period
- **THEN** totals, top sites and focus score cover all 7 days and the subject names the week's first and last day

#### Scenario: Usage read fails or is too large
- **GIVEN** two children, with usage reads failing for the first, and separately more than 30 pages for it
- **WHEN** `buildDigest` runs
- **THEN** the first section says "Usage unavailable" with none of its partial data, and the second is complete

#### Scenario: Only the family's data
- **GIVEN** two families with children and incidents
- **WHEN** the digest for family A is built
- **THEN** no name, device or domain of family B appears and every query is filtered by A's child ids

#### Scenario: Resolved and open incident
File: `apps/web/src/lib/digest/content.test.ts`
- **GIVEN** child "Mia" with a site-access incident from `13:00` to `13:30` on Firefox and Windows, and another started at `18:00` and not resolved, timezone `UTC`
- **WHEN** `buildDigest` runs for a daily period
- **THEN** Mia's section has `Site access off:` with lines `<Browser> on <OS>: from <start> to <end>` or `to still off`: `Firefox on Windows: from 13:00 to 13:30` and `Firefox on Windows: from 18:00 to still off`
- **AND** with two children and only one incident, `Site access off:` appears once, in that child's section, and `DigestSource.listSiteAccessIncidents(childIds, start, end)` was called with both child ids

#### Scenario: Listing fails
File: `apps/web/src/lib/digest/send.test.ts`
- **GIVEN** a due family and a source whose `listSiteAccessIncidents` rejects
- **WHEN** `handleDigestSend` runs
- **THEN** nothing is mailed, the claim is released and the response counts it as `failed` 1

#### Scenario: Store reads the family's incidents in the period
File: `apps/web/src/lib/digest/supabase-store.test.ts`
- **GIVEN** a fake client with incidents of three devices, one started before the period, one inside it, one after it
- **WHEN** `listSiteAccessIncidents(childIds, start, end)` runs, and then with a client that returns an error
- **THEN** it returns only the incident inside the period with the child id, browser, OS, `startedAt` and `resolvedAt`, and the second call throws

### Requirement: Digest delivery
`handleDigestSend` SHALL, for each family with a due period, claim `(family, frequency, period_start)` (skip if it exists), send the digest to every parent, keep the claim if at least one send succeeded or there are no recipients, and release it if all sends failed or building failed. One family failing SHALL NOT stop the others. Logs SHALL hold counts only.

#### Scenario: Once per period with two parents
- **GIVEN** a daily family with parents `a@x.test` and `b@x.test` and a store that behaves like the real one
- **WHEN** the handler runs twice within the same period
- **THEN** the mailer sent exactly two messages, one per address, and the responses are `200 { sent: 1, skipped: 0, failed: 0 }` then `200 { sent: 0, skipped: 1, failed: 0 }`

#### Scenario: Missed send is sent at the next run
- **GIVEN** a daily family, hour 8, never sent, and now `2026-11-18T13:00:00Z`
- **WHEN** the handler runs
- **THEN** the digest for the period starting `2026-11-17` is sent

#### Scenario: Claim lost or no parents
- **GIVEN** `claimDigest` returns false for one family, and another family has no parent e-mail
- **WHEN** the handler runs
- **THEN** nothing is sent for either, the second claim stays and `skipped` is 2

#### Scenario: Send failures
- **GIVEN** two parents and a mailer rejecting every send, then one rejecting only the first
- **WHEN** the handler runs
- **THEN** in the first case the claim is released, `failed` is 1 and a later run with a working mailer sends; in the second the claim stays and `sent` is 1

#### Scenario: Failures are isolated
- **GIVEN** two due families with a build error for the first, and separately a store failure while listing families
- **WHEN** the handler runs
- **THEN** the first claim is released and the second is sent (`failed` 1, `sent` 1); the listing failure gives `500 { error: "server_error" }` and no mail

#### Scenario: Logs carry only counts
- **GIVEN** any run
- **WHEN** the handler logs
- **THEN** the log contains no e-mail address, child name, domain, token or family id

### Requirement: Authentication and fail-closed configuration
The endpoint SHALL accept only `Authorization: Bearer <ALERT_CRON_SECRET>`, compared in constant time, else `401 { "error": "unauthorized" }` with no store or mailer call. If the secret is unset or empty it SHALL respond `500` and accept nothing. If `RESEND_API_KEY`, `ALERT_FROM_EMAIL` or `APP_URL` is missing it SHALL respond `500` before any claim.

#### Scenario: Wrong credentials
- **GIVEN** secret `s3cret`
- **WHEN** called with `null`, `""`, `"s3cret"`, `"Basic s3cret"`, `"Bearer wrong"`
- **THEN** each is `401 { error: "unauthorized" }` and no store or mailer method is called

#### Scenario: Not configured
- **GIVEN** the secret unset, then valid auth with `APP_URL` missing, then with the mail key missing
- **WHEN** the handler is called
- **THEN** each response is `500 { error: "server_error" }` and `claimDigest` is never called

### Requirement: Scheduled trigger and purge
Job `send-digests` SHALL run `call_send_digests()` every 15 minutes when `pg_cron` and `pg_net` exist. The function SHALL POST to `<app_url>/api/digest/send` with the Vault bearer secret and `timeout_milliseconds` 10000, and only warn if the Vault `app_url` or secret is missing. `purge_digest_runs()` SHALL delete rows, including `weekly_report` claims, older than 90 days, daily. The endpoint SHALL run the weekly report only after a digest 200 and return the digest response unchanged.

#### Scenario: Migration loads and Vault handling
- **GIVEN** PGlite has no `pg_cron`, with stubs for `vault.decrypted_secrets` and `net.http_post`
- **WHEN** the migration runs, then `call_send_digests()` runs without secrets, then with both
- **THEN** the migration succeeds and the functions `call_send_digests`, `purge_digest_runs` and `resolve_offline_alerts` exist and are not executable by `anon` or `authenticated`; the first call warns and makes no request; the second calls `net.http_post` once with `timeout_milliseconds` 10000

#### Scenario: Purge
- **GIVEN** `digest_runs` rows claimed 91 and 89 days ago
- **WHEN** `purge_digest_runs()` runs
- **THEN** only the 91-day-old row is deleted

#### Scenario: Purge removes report claims
- **GIVEN** `digest_runs` rows with frequency `weekly_report` claimed 91 and 89 days ago
- **WHEN** `purge_digest_runs()` runs
- **THEN** only the 91-day-old row is deleted

#### Scenario: Cron wiring on production
- **GIVEN** the migration is applied and the Vault secrets exist
- **WHEN** `select jobname, schedule from cron.job` runs and a test family is due (manual check after merge, noted in the PR)
- **THEN** `send-digests` is listed with `*/15 * * * *` and one digest arrives

#### Scenario: Route runs both
- **GIVEN** valid auth, a due daily digest and a due opted-in report with fake stores and mailer
- **WHEN** the route handler is called
- **THEN** the response is `200` with the digest counts only, and both the digest and the report were mailed

#### Scenario: Digest failure stops the report
- **GIVEN** a digest run answering `500`, and separately wrong credentials
- **WHEN** the route handler is called
- **THEN** the response is that `500` or `401` and no report claim or mail happens

### Requirement: Offline endpoint records incidents without e-mail
`handleOfflineAlerts` SHALL keep its authentication and fail-closed secret check, find offline devices, claim each incident with `emailed_at` null (skip if the row exists), resolve returned incidents (`resolved_at` = now), and SHALL NOT send e-mail. `resolve_offline_alerts(p_now)` SHALL be executable by `service_role` only and SHALL also resolve an open incident when another device of the same child has `last_seen_at` after the incident's `incident_last_seen_at` and after `p_now - 15 minutes`.

#### Scenario: Incident recorded, nothing mailed
- **GIVEN** one offline device and a fake store and mailer
- **WHEN** the handler runs twice
- **THEN** the claim is made once with `emailed_at` null, the mailer is never called, and the responses are `200 { recorded: 1, skipped: 0 }` then `200 { recorded: 0, skipped: 0 }`

#### Scenario: Returned device resolves its incident
- **GIVEN** an alert with `incident_last_seen_at` `11:40`, null `resolved_at`, and its device `last_seen_at` `11:55`, and another alert whose device still has `last_seen_at` equal to its incident
- **WHEN** `resolve_offline_alerts(p_now)` runs twice
- **THEN** the first alert's `resolved_at` equals `p_now` after the first run and is unchanged after the second, and the other stays unresolved

#### Scenario: Active sibling resolves an open incident
- **GIVEN** `p_now` `12:00`, an open incident (`incident_last_seen_at` `11:40`) on a Firefox device that stays silent, and a Chrome device of the same child with `last_seen_at` `11:55`
- **WHEN** `resolve_offline_alerts(p_now)` runs twice
- **THEN** the incident's `resolved_at` equals `p_now` after the first run and is unchanged after the second

#### Scenario: Sibling that does not cover leaves the incident open
- **GIVEN** an open incident (`incident_last_seen_at` `11:40`), a sibling device of the same child with `last_seen_at` `11:30`, and a device of another child with `last_seen_at` `11:55`; and separately Chrome last seen 20 min before `p_now` and Firefox last seen 3 h before `p_now`, both with open incidents (`incident_last_seen_at` equal to their `last_seen_at`)
- **WHEN** `resolve_offline_alerts(p_now)` runs
- **THEN** the first incident stays unresolved, and neither the Chrome nor the Firefox incident is resolved

#### Scenario: Find, claim and resolve in one run
- **GIVEN** Firefox last seen 09:00 (covered by Chrome until then, so no incident), Chrome last seen 12:00, and `p_now` 12:15
- **WHEN** `find_offline_devices(p_now)` runs, both devices are claimed, and `resolve_offline_alerts(p_now)` runs
- **THEN** both devices are returned, both incidents are created, and both stay unresolved (tested in `supabase/tests/digest-emails.test.ts`)

#### Scenario: Function attributes kept
- **GIVEN** the migration is applied
- **WHEN** the catalog is read for both functions
- **THEN** `find_offline_devices` is `stable` and security invoker, `resolve_offline_alerts` is `security definer`, both have `search_path` set to empty, and only `service_role` can execute them

#### Scenario: Store failure and unconfigured secret
- **GIVEN** `findOfflineDevices` rejects, and separately an empty secret
- **WHEN** the handler runs
- **THEN** the first is `500 { error: "server_error" }`; the second is `500` and the store is never called

### Requirement: Digest activity card
The digest SHALL carry an HTML part with, per child, the overview's activity card for the period ("Last 24 hours" daily, "Last 7 days" weekly): active time, last connection and browser (or "Never connected"), blocked attempts per site, the top 5 sites with category and a bar in the category colour, and time per category with the family's overrides, then the child's incidents and focus score. Names and domains SHALL be HTML-escaped.

#### Scenario: Activity card in the e-mail
File: `apps/web/src/lib/digest/content.test.ts`
- **GIVEN** child `Mia <b>&</b>` with 6 sites, the override `chatgpt.com productivity`, devices Chrome, Firefox (newest, 16:34) and Edge (never seen), and blocks `tiktok.com` twice and `roblox.com` once in the period and one before it
- **WHEN** `buildDigest` runs for a daily period in `UTC`
- **THEN** the HTML escapes the name, says `Last 24 hours`, `26 min`, `Firefox`, `16:34`, `tiktok.com × 2`, `roblox.com × 1`, lists exactly the top 5 sites in order with `chatgpt.com` as `Productivity`, bars of `100%` and `80%`, the categories, and the dashboard link

#### Scenario: A custom category reads as its name
File: `apps/web/src/lib/digest/content.test.ts`
- **GIVEN** chatgpt.com moved into the family's custom category "AI tools"
- **WHEN** `buildDigest` runs
- **THEN** the HTML names `AI tools` and never shows the category id, and the text says `By category: AI tools 4 min`

#### Scenario: Weekly card covers the week
File: `apps/web/src/lib/digest/content.test.ts`
- **WHEN** `buildDigest` runs for a weekly period for a child without devices or blocks
- **THEN** the HTML says `Last 7 days`, `Never connected` and `No blocked attempts`

#### Scenario: Sends the HTML part with the text
File: `apps/web/src/lib/digest/send.test.ts`
- **WHEN** the built digest has an HTML part
- **THEN** every send carries it

### Requirement: Digest card text and failures
The text part SHALL add the last connection, blocked attempts and time per category. If the overrides cannot be read the digest SHALL NOT be built, so the claim is released and the next run retries; if devices or blocks cannot be read, the child's section says "Usage unavailable".

#### Scenario: Card lines in the text
File: `apps/web/src/lib/digest/content.test.ts`
- **GIVEN** the child of "Activity card in the e-mail"
- **WHEN** `buildDigest` runs
- **THEN** the text says `Last connected: Firefox, 16:34`, `Blocked attempts: tiktok.com × 2, roblox.com × 1` and `By category: Education 10 min, Entertainment 8 min, Productivity 4 min`

#### Scenario: Card reads fail
File: `apps/web/src/lib/digest/content.test.ts`
- **GIVEN** a source whose device read rejects, and separately one whose override read rejects
- **WHEN** `buildDigest` runs
- **THEN** the first says `Usage unavailable` in text and HTML with none of the child's sites, and the second rejects

#### Scenario: Store reads devices, blocks in the period and the family's categories
File: `apps/web/src/lib/digest/supabase-store.test.ts`
- **GIVEN** devices, block events before, inside and after the period and of another family, and global, family and other-family category rows
- **WHEN** `listDevices`, `listBlocks` and `listOverrides` run, and then with a client that returns an error for each table
- **THEN** they return only the given children's devices and the blocks inside the period, the global rows overridden by the family's, and each throws on the error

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
