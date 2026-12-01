## ADDED Requirements

### Requirement: The badge counts custom categories
The badge SHALL show the minutes left of a custom category's limit on a site in that category, counting local and other devices' custom seconds.

#### Scenario: Custom minutes left
File: `apps/extension/lib/custom-categories.test.ts`
- **GIVEN** a 10 min limit on "School videos", 300 s local and 180 s on other devices today
- **WHEN** the child opens youtube.com
- **THEN** the badge shows `2`
