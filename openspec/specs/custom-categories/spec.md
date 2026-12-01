# custom-categories Specification

## Purpose
Lets a parent make the family's own categories next to the 9 built-in ones, move sites into them and use them for daily limits, category blocks and reports, without breaking installed extensions (ADR 0026).

## Requirements

### Requirement: Family categories are stored per family
Table `family_categories (id, family_id, name, created_at)` SHALL hold a family's own categories: the name trimmed and 1 to 40 characters, unique per family ignoring case, at most 30 per family. RLS SHALL limit every operation to the parent's family; parents SHALL update only `name`. The migration SHALL be additive (no drop, rename, truncate, delete or retype).

#### Scenario: Names and limits
File: `supabase/tests/custom-categories.test.ts`
- **GIVEN** a parent of a family
- **WHEN** they insert names `""`, `" padded"`, 41 characters, `School videos`, then `school VIDEOS`, then a 31st category
- **THEN** the first three and the 31st fail, `School videos` succeeds, `school VIDEOS` fails with `23505`, and another family can still use `School videos`

#### Scenario: Family isolation
File: `supabase/tests/custom-categories.test.ts`
- **GIVEN** a category of family B
- **WHEN** a parent of family A selects, renames, deletes it or inserts a row for family B, or moves an own category to family B
- **THEN** A sees no row, changes nothing, the insert fails with `42501` and the move fails

#### Scenario: Migration is additive
File: `supabase/tests/custom-categories.test.ts`
- **GIVEN** the migration file
- **WHEN** its statements (comments removed) are read
- **THEN** they contain no `drop`, `truncate`, `rename`, `delete from`, `alter column` or ` type `

### Requirement: Deleting a category is one statement that fails closed
Deleting a row of `family_categories` SHALL, in the same statement, remove the family rows of `domain_categories` that point at it (their sites go back to built-in), its limits and its blocks, and SHALL bump the rules version of the family's children.

#### Scenario: Cascade on delete
File: `supabase/tests/custom-categories.test.ts`
- **GIVEN** a category with a site `gone.test`, a limit and a block, and a built-in family row `kept.test`
- **WHEN** the parent deletes the category
- **THEN** `gone.test`, the limit and the block are gone, `kept.test` stays and the child's rules version is higher

#### Scenario: Changes reach devices
File: `supabase/tests/custom-categories.test.ts`
- **WHEN** a category is renamed, and a limit and a block are added for it
- **THEN** each change raises the child's rules version

### Requirement: Family category data access
`createFamilyCategory`, `renameFamilyCategory` and `deleteFamilyCategory` (`apps/web/src/lib/family-categories.ts`) SHALL validate the name (trim, collapse spaces, 1 to 40 characters, not a built-in name) before any write, use the parent's session client, and map `23505` to `duplicate`, `23514` to `too_many`, no row to `not_found` and other errors to `failed` without detail. Delete SHALL be a single delete by id. `listFamilyCategories` SHALL sort by name ignoring case and fail closed.

#### Scenario: Create, rename, delete
File: `apps/web/src/lib/family-categories.test.ts`
- **WHEN** a parent creates `  School   videos `, renames a category to ` Videos ` and deletes it
- **THEN** the insert is `{ family_id, name: "School videos" }`, the update is `{ name: "Videos" }` by id, and the delete is one delete by id with no other call

#### Scenario: Invalid input and errors
File: `apps/web/src/lib/family-categories.test.ts`
- **WHEN** the name is blank, 41 characters or `Games`, or the store answers `23505`, `23514` or another error
- **THEN** the result is `invalid_name`, `invalid_name`, `duplicate` (no write), then `duplicate`, `too_many` and `failed` with no database text

### Requirement: Your categories card
The Categories page SHALL show a "Your categories" card: each custom category with a rename field and a Delete button, a note that deleting moves its sites back and removes its limits and blocks, and a "New category" input with "Add category". Errors SHALL read: `invalid_name` "Enter a category name of 1 to 40 characters", `duplicate` "A category with that name already exists", `too_many` "You can have up to 30 categories of your own". Actions SHALL redirect back to the page.

#### Scenario: Card forms
File: `apps/web/src/components/category-map-view.test.ts`
- **GIVEN** categories "School videos" and "Reading"
- **WHEN** the page renders
- **THEN** there is one Add category form with `maxLength="40"`, and per category a Rename and a Delete form carrying its id, listed by name (Reading first)

#### Scenario: Actions
File: `apps/web/src/app/dashboard/categories/actions.test.ts`
- **WHEN** a parent adds ` School videos `, renames and deletes a category, or acts without a session
- **THEN** the writes go to `family_categories` for the parent's family, the page is revalidated, and errors redirect with `?error=<code>`

### Requirement: Custom categories in every category picker
Move to, Block a category, the daily limits card and the website filter on the Categories page SHALL list the built-in categories and then the family's categories by name; a custom category SHALL read as its name and use one neutral colour.

#### Scenario: Pickers
File: `apps/web/src/components/category-map-view.test.ts`, `apps/web/src/components/block-rules-view.test.ts`, `apps/web/src/components/daily-limits-card.test.ts`
- **GIVEN** a custom category "School videos"
- **WHEN** the Categories page, the block form and the limits card render
- **THEN** the option values are the 9 built-in categories then its id, its label is "School videos", and the limits card has one more minutes input `limit_<id>`

### Requirement: Category keys are shared
`@fg/shared` SHALL export `CategoryKey`, `isCategoryKey`, `isCustomCategoryId` (lowercase uuid), `normalizeCategoryName`, `mergeCategoryOverrides` (custom on top) and `categoryKeyOf(domain, overrides)`, which resolves like `categorize` (most specific host wins, seed fallback) with values that may be custom ids. `categoryDomains`, `summarizeDay`, `summarizeWeek` and `buildTimeline` SHALL accept such overrides and count custom keys.

#### Scenario: Resolution
File: `packages/shared/src/custom-categories.test.ts`
- **GIVEN** global `youtube.com` and `music.youtube.com` entertainment, and the family's `youtube.com` in a custom category
- **WHEN** `categoryKeyOf` runs
- **THEN** `youtube.com` and `m.youtube.com` give the custom id, `music.youtube.com` gives entertainment, `roblox.com` games and `example.com` other

#### Scenario: Domains and summaries
File: `packages/shared/src/custom-categories.test.ts`
- **WHEN** `categoryDomains` asks for the custom id, and the summaries see youtube.com in the custom category
- **THEN** the domains are `vimeo.com, youtube.com`, entertainment no longer includes youtube.com, and the seconds are counted under the id
