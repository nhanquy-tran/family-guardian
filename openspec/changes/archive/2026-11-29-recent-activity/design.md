## Decisions
- Minutes come from the existing `usage_timeline(child_id, tz, day)` for the local day of now and of now minus 12 hours, paged with `.range()`. A row's time is `dayRangeUtc(day, tz).startUtc` plus `minute_of_day` minutes; rows from 12 hours ago up to now count. Summing per-minute rows already aggregated in SQL is what `buildTimeline` does (no raw `usage_minutes`).
- Blocked attempts come from `block_events` for the child's devices since now minus 12 hours (parents can select them under RLS), paged.
- Categories use global then family overrides (family wins), as `loadUsage` does.
- "Last connected" is the newest `devices.last_seen_at` of the child (any heartbeat, also idle), "active now" uses `ONLINE_THRESHOLD_MS`; "last browsing" is the newest minute with usage in the window.
- The module is pure (`summarizeRecent`) plus one loader (`loadRecentActivity`); the page stays thin. Absolute times use `LocalTime`.

## Data model
None.

## Contracts
None.

## Failure modes
Any failed read shows "Recent activity could not be loaded" in place of the cards; the focus overview below still renders from its own loader.

## Alternatives
A new SQL function for a rolling window would avoid two timeline calls, but needs a migration for a view the existing functions already serve.

## ADR impact
None. Uses only data already stored (ADR 0005).
