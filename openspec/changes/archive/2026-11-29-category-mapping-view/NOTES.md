Built locally in the gate session (factory API balance below `min_balance_usd`), following the factory order: spec, failing tests, code.

## Docs to update
- `docs/architecture.md`: the Categories page shows the full mapping (`src/lib/category-map.ts`: seed list, global and family overrides, sites visited in the last 7 days through `usage_by_day`).

## Notes for later
- The Categories nav link has no `?tz=`, so "visited this week" uses UTC day boundaries there. It only shifts which edge-day sites count as visited.
