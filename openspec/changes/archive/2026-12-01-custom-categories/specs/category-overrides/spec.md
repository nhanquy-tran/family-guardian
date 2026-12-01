## ADDED Requirements

### Requirement: Sites move into a custom category
`saveCategoryOverride` SHALL accept a custom category id and upsert the family row with `category: "other"` and `custom_category_id`; a foreign key SHALL keep the id inside the family. Moving a site out of a custom category SHALL update the row and clear `custom_category_id`. The category map SHALL show a custom row as the family's change, by name.

#### Scenario: Into a custom category
File: `apps/web/src/lib/category-overrides.test.ts`
- **WHEN** a parent moves youtube.com into a custom category
- **THEN** the upsert is `{ family_id, domain: "youtube.com", category: "other", custom_category_id: <id> }` on `family_id,domain`

#### Scenario: Out of a custom category
File: `apps/web/src/lib/category-overrides.test.ts`
- **GIVEN** youtube.com in a custom category
- **WHEN** the parent moves it to education
- **THEN** one update sets `{ category: "education", custom_category_id: null }` for the family and domain

#### Scenario: Only the family's categories
File: `supabase/tests/custom-categories.test.ts`
- **WHEN** a family row points at another family's category, a built-in category other than `other`, or a global row points at a category
- **THEN** each insert fails

#### Scenario: Map and confirmation
File: `apps/web/src/lib/category-map.test.ts`, `apps/web/src/components/category-map-view.test.ts`
- **GIVEN** the family's youtube.com in "School videos"
- **WHEN** the map loads and youtube.com is checked or moved
- **THEN** m.youtube.com reads "School videos" as "your change", and the confirmation reads `youtube.com: Entertainment → School videos`
