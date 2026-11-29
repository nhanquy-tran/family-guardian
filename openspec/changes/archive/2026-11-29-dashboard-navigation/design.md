## Decisions
- A new `deviceActivity` returns `active`, `idle` or `offline`; `deviceStatus` and its requirement stay as they are. `OFFLINE_AFTER_MS` is 15 minutes, the same as `find_offline_devices`, so the badge says Offline only when an alert could fire.
- Example sites are the first 4 per category in the seed list order, which lists the best-known sites first. They are built-in examples; the full mapping with family changes is on the Categories page (#209).
- Option values stay lowercase; only labels are capitalised (`categoryLabel`).

## Data model
None.

## Contracts
None.

## Failure modes
None new; the pages keep their error messages.

## Alternatives
Tabs per section: more structure than an MVP needs, since the sections already sit on one page.

## ADR impact
None.
