## ADDED Requirements

### Requirement: Recent activity shows custom categories
`loadRecentActivity` SHALL read `family_categories` with `.range()` and the custom rows of `domain_categories`, and fail closed. A site in a custom category SHALL count under it in "By category" and its top-site pill SHALL show the name.

#### Scenario: Custom category on the overview
File: `apps/web/src/lib/recent-activity.test.ts`, `apps/web/src/components/recent-activity-view.test.ts`
- **GIVEN** vnexpress.net in the custom category "Reading" with 180 s and social 90 s
- **WHEN** the card renders
- **THEN** the pill and By category show "Reading" (before Social), news has 0 s, and the id never appears
