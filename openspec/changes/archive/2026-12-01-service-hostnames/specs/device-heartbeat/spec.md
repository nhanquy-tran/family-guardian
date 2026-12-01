## MODIFIED Requirements

### Requirement: Invalid, stale, future and malformed entries are skipped
Every entry SHALL be validated on its own with `UsageEntry`. An entry SHALL be skipped, without error, when it fails `UsageEntry`, is older than the current UTC minute minus 7 days, is later than the current UTC minute plus 5 minutes (clock drift), is not a whole minute, has a `domain` not matching `^[a-z0-9-]+(\.[a-z0-9-]+)+$`, or has a `domain` that is not its own reported site (`reportedSite(domain) !== domain`: only registrable domains and one-label hostnames of `SERVICE_DOMAINS` are kept). The other entries SHALL be stored and the response SHALL be `200`.

#### Scenario: One invalid entry among valid ones
- **GIVEN** a valid token
- **WHEN** it sends entries `{2026-11-17T10:03:00Z, youtube.com, 40}`, `{2026-11-17T10:03:00Z, khanacademy.org, 61}` and `{2026-11-17T10:04:00Z, khanacademy.org, 60}`
- **THEN** the response is `200 { rulesVersion: 3 }`
- **AND** `upsertUsage` receives only the `youtube.com` and the `10:04:00` rows

#### Scenario: Seconds out of range
- **GIVEN** a valid token
- **WHEN** it sends entries for `youtube.com` at `10:03:00Z` with seconds `0`, `61`, `-5` and `1.5`, and one valid entry with seconds `60`
- **THEN** the response is `200`
- **AND** `upsertUsage` receives only the row with seconds `60`

#### Scenario: Non-ISO minute
- **GIVEN** a valid token
- **WHEN** it sends an entry with `minuteUtc` `"yesterday"`, one with `"2026-11-17 10:03"`, one with the number `1763373780`, and one valid entry
- **THEN** the response is `200`
- **AND** `upsertUsage` receives only the valid row

#### Scenario: Entry that is not an object
- **GIVEN** a valid token
- **WHEN** it sends `entries` `[null, "x", 5, {valid entry}]`
- **THEN** the response is `200` and only the valid entry is upserted

#### Scenario: Age and clock skew limits
- **GIVEN** a valid token and now `2026-11-17T10:05:30Z`
- **WHEN** it sends entries for `2026-11-10T10:05:00Z` (exactly 7 days before the minute of now), `2026-11-10T10:04:00Z` (older than 7 days), `2026-11-17T10:05:00Z` (current minute), `2026-11-17T10:10:00Z` (exactly 5 minutes ahead of the minute of now), `2026-11-17T10:11:00Z` (6 minutes ahead) and `2026-11-18T00:00:00Z` (a day ahead), all domain `youtube.com` seconds `10`
- **THEN** the response is `200 { rulesVersion: 3 }`
- **AND** `upsertUsage` receives only the rows for `2026-11-10T10:05:00.000Z`, `2026-11-17T10:05:00.000Z` and `2026-11-17T10:10:00.000Z`

#### Scenario: Not a whole minute
- **GIVEN** a valid token
- **WHEN** it sends an entry with `minuteUtc` `2026-11-17T10:03:30Z` and one with `2026-11-17T10:04:00Z`
- **THEN** only the `10:04:00` row is upserted

#### Scenario: Domain the database would reject
- **GIVEN** a valid token
- **WHEN** it sends entries with domains `localhost`, `YouTube.com`, `youtube.com/watch` and `youtube.com`
- **THEN** only the `youtube.com` row is upserted
- **AND** the response is `200`

#### Scenario: Service hostnames accepted, other hostnames skipped
File: `apps/web/src/lib/device/heartbeat.test.ts`
- **GIVEN** a valid token
- **WHEN** it sends entries with domains `docs.google.com`, `outlook.live.com`, `google.com`, `bbc.co.uk`, `192.168.1.10`, `foo.example.com`, `www.google.com`, `a.docs.google.com` and `www.youtube.com`
- **THEN** only the rows for `docs.google.com`, `outlook.live.com`, `google.com`, `bbc.co.uk` and `192.168.1.10` are upserted, the response is `200` and `log` reports 4 skipped

#### Scenario: All entries skipped
- **GIVEN** a valid token
- **WHEN** it sends only an entry more than 5 minutes ahead
- **THEN** the response is `200`, `upsertUsage` is not called and `updateDevice` is called
