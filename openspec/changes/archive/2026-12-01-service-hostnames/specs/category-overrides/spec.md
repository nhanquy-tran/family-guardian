## ADDED Requirements

### Requirement: The category map checks and moves service hostnames
`describeDomain` SHALL describe a service hostname such as `docs.google.com` by its own built-in category, and `saveCategoryOverride` SHALL store an override for that hostname as given (without reducing it to `google.com`). A family override on `google.com` SHALL apply to a hostname without its own override.

#### Scenario: docs.google.com on the map
File: `apps/web/src/lib/category-map.test.ts`
- **GIVEN** no global overrides and a family override `google.com games` (id `ov-g`)
- **WHEN** `describeDomain("docs.google.com")` runs with no family overrides, then with that override, then with that override and `docs.google.com education` (id `ov-d`)
- **THEN** the first is `productivity`, source `built-in`; the second is `games`, built-in `productivity`, source `family`, override `ov-g`; the third is `education`, source `family`, override `ov-d`

#### Scenario: Moving docs.google.com
File: `apps/web/src/lib/category-overrides.test.ts`
- **WHEN** `saveCategoryOverride(client, "https://docs.google.com/document/d/1", "education")` runs
- **THEN** the upsert row has `domain` `docs.google.com` and `category` `education`
