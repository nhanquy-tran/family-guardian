## ADDED Requirements

### Requirement: Report categories use the family's categories
The top categories SHALL be computed with the family's overrides, including custom categories named by their (HTML-escaped) name. The store SHALL read only the given family's rows (service role). If they cannot be read, the report SHALL use the built-in categories and still be sent.

#### Scenario: Custom category in the report
File: `apps/web/src/lib/digest/weekly-report.test.ts`, `apps/web/src/lib/digest/supabase-store.test.ts`
- **GIVEN** youtube.com in "School <videos>" with 50 min and roblox.com 20 min
- **WHEN** the report is built, and separately the category read fails
- **THEN** it lists "School <videos>: 50 min" (escaped in HTML) and "games: 20 min", and with the failure "entertainment: 50 min"
