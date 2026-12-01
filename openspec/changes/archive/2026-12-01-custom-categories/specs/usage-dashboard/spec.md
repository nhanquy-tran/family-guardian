## ADDED Requirements

### Requirement: Usage shows custom categories
`loadUsage` SHALL resolve the family's custom rows and return the family's categories (failing closed on either read). The today and week views SHALL show custom categories by name in the legend, bars, timeline and top-site pills, after the built-in ones, in the neutral colour.

#### Scenario: Custom category in the views
File: `apps/web/src/lib/usage.test.ts`
- **GIVEN** youtube.com in "School videos" with 600 s today
- **WHEN** the today and week views render
- **THEN** both show "School videos", not "Entertainment", and never the id

#### Scenario: Read failure
File: `apps/web/src/lib/usage.test.ts`
- **WHEN** reading the family's categories fails
- **THEN** the page shows the usage error
