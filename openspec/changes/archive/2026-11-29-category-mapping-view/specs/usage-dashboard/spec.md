## MODIFIED Requirements

### Requirement: Change category from top sites
Every site in the usage page's "Top sites" lists (Today and Week) SHALL show its current category (family overrides applied, capitalised) and a "Change category" link to `/dashboard/categories?domain=<encoded domain>`, a plain anchor that works without JavaScript.

#### Scenario: Top sites link to the categories form
File: `apps/web/src/components/usage-change-category.test.ts`
- **GIVEN** a usage result whose top sites are `youtube.com` and `docs.google.com`
- **WHEN** `UsageView` renders the Today view and the Week view
- **THEN** each markup contains `<a` elements with text `Change category` and `href` `/dashboard/categories?domain=youtube.com` and `/dashboard/categories?domain=docs.google.com`

#### Scenario: Top sites show their category
File: `apps/web/src/components/usage-change-category.test.ts`
- **GIVEN** a usage result with top site `youtube.com` and the override `youtube.com education`
- **WHEN** `UsageView` renders the Today view
- **THEN** the `youtube.com` row contains `Education`

#### Scenario: No sites, no links
File: `apps/web/src/components/usage-change-category.test.ts`
- **WHEN** `UsageView` renders a day with no top sites
- **THEN** the markup contains `No activity yet.` and no `Change category`
