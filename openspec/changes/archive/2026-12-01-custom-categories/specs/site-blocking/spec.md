## ADDED Requirements

### Requirement: Custom categories can be blocked
`child_custom_category_blocks (child_id, category_id)` SHALL hold blocked custom categories, with RLS requiring both in the parent's family. `addCategoryRule` SHALL insert a custom id there (`23505` gives `duplicate`); `listBlockRules` SHALL list them as category rules with id `custom:<category id>`; `removeBlockRule` SHALL delete such a rule by child and category id.

#### Scenario: Add, list, remove
File: `apps/web/src/app/dashboard/children/[childId]/rules/actions.test.ts`, `apps/web/src/lib/block-rules.test.ts`
- **WHEN** a parent blocks a custom category, lists the rules and removes it
- **THEN** the insert is `{ child_id, category_id }` in `child_custom_category_blocks`, the list shows it before the domain rules, and the delete filters by child and category id

### Requirement: Rules API carries custom categories in new optional fields
The rules response SHALL keep `limits`, `categoryOverrides` and `otherUsage` free of custom values. When the family has custom categories it SHALL add `customCategories` (at most 30), `customOverrides` and `customLimits` for listed categories only. Blocked custom categories SHALL be expanded into `domains`. Heartbeat and rules responses SHALL send other devices' custom seconds as `otherCustomUsage`. A failed custom read SHALL give `500`. The 0.3.0 schema SHALL still parse the response.

#### Scenario: New fields only
File: `apps/web/src/lib/device/rules-endpoint-custom.test.ts`
- **GIVEN** the family's youtube.com and vimeo.com in "School videos" with a 30 min limit, and a stale row for a category that is not listed
- **WHEN** the device fetches its rules
- **THEN** the custom fields carry the category, both sites and the limit, `categoryOverrides` has no custom id, and the stale row is ignored

#### Scenario: Blocks become domains
File: `apps/web/src/lib/device/rules-endpoint-custom.test.ts`
- **WHEN** "School videos" is blocked, and separately entertainment is blocked
- **THEN** `domains` is `vimeo.com, youtube.com`, and the entertainment block does not include youtube.com

#### Scenario: Old schema still parses
File: `packages/shared/src/custom-categories.test.ts`
- **GIVEN** the rules schema of extension 0.3.0
- **WHEN** it parses a response with every new field
- **THEN** parsing succeeds, the limits and overrides are the built-in ones and no custom field is kept

#### Scenario: Other custom usage
File: `apps/web/src/lib/device/heartbeat.test.ts`, `apps/web/src/lib/device/supabase-store.test.ts`
- **GIVEN** another device used youtube.com (in a custom category) 60 s and roblox.com 300 s
- **WHEN** the heartbeat answers
- **THEN** `otherUsage.seconds` is `{ games: 300 }` and `otherCustomUsage.seconds` is `{ <id>: 60 }`
