# category-overrides Specification

## Purpose
Parents correct the category of a domain for their whole family; the override wins over the seed and global rows and reaches every child's device through `rules_version`.

Test files:
- `supabase/tests/category-overrides.test.ts` (PGlite, all migrations applied)
- `apps/web/src/lib/category-overrides.test.ts` (fake client)
- `apps/web/src/components/category-overrides-view.test.ts` (`renderToStaticMarkup`)

## Requirements

### Requirement: Family overrides are protected and bump the rules version
Family rows in `domain_categories` SHALL be readable and writable only by parents of that family; global rows (`family_id` null) SHALL be readable but never writable by parents. Insert, update and delete of a family row SHALL increase `rules_version` of every child of that family and of no other family.

#### Scenario: Parent reads global and own rows only
File: `supabase/tests/category-overrides.test.ts`
- **GIVEN** a global row, a row of family A and a row of family B
- **WHEN** parent A selects from `domain_categories`
- **THEN** the global row and A's row are returned and B's row is not

#### Scenario: Parent cannot write global or foreign rows
File: `supabase/tests/category-overrides.test.ts`
- **WHEN** parent A inserts a row with `family_id` null, updates and deletes the global row, inserts a row for family B, and updates and deletes B's row
- **THEN** the inserts fail with an RLS violation and the updates and deletes affect zero rows

#### Scenario: Family changes bump every child of the family only
File: `supabase/tests/category-overrides.test.ts`
- **GIVEN** family A with two children and family B with one child
- **WHEN** parent A inserts an override, changes its category and deletes it
- **THEN** each step increases `rules_version` of both of A's children by 1 and B's child is unchanged

### Requirement: Override data access
`listCategoryOverrides(client)`, `saveCategoryOverride(client, domainInput, category)` and `removeCategoryOverride(client, id)` SHALL use the given session client. Input SHALL be validated before any write: the domain with `normalizeBlockDomain`, the category against `CATEGORIES`. Store errors SHALL return an error code and never throw.

#### Scenario: Save normalises the domain and upserts
File: `apps/web/src/lib/category-overrides.test.ts`
- **GIVEN** a fake client that returns family id `fam-1` for `parents`
- **WHEN** `saveCategoryOverride(client, " https://www.YouTube.com/watch?v=x ", "education")` is called
- **THEN** the fake receives one upsert into `domain_categories` with `{ family_id: "fam-1", domain: "youtube.com", category: "education" }` and conflict target `family_id,domain`
- **AND** the result is `{ ok: true }`

#### Scenario: Invalid input is not written
File: `apps/web/src/lib/category-overrides.test.ts`
- **WHEN** `saveCategoryOverride` is called with domain `"localhost"` and category `"games"`, then with domain `"youtube.com"` and category `"music"`
- **THEN** the results are `{ ok: false, error: "invalid_domain" }` and `{ ok: false, error: "invalid_category" }`
- **AND** the fake client receives no write

#### Scenario: Missing family fails closed
File: `apps/web/src/lib/category-overrides.test.ts`
- **GIVEN** the fake `parents` query returns no row, then an error
- **WHEN** `saveCategoryOverride(client, "youtube.com", "education")` is called
- **THEN** each result is `{ ok: false, error: "failed" }` and no upsert is made

#### Scenario: Save store failure
File: `apps/web/src/lib/category-overrides.test.ts`
- **GIVEN** the fake upsert returns an error
- **WHEN** `saveCategoryOverride(client, "youtube.com", "education")` is called
- **THEN** the result is `{ ok: false, error: "failed" }` and nothing throws

#### Scenario: List returns the family's rows sorted
File: `apps/web/src/lib/category-overrides.test.ts`
- **GIVEN** the fake returns rows `zeta.com games`, `alpha.com education` for the family
- **WHEN** `listCategoryOverrides(client)` is called
- **THEN** the query excludes global rows (`family_id` not null) and the result is `{ ok: true, overrides }` in the order `alpha.com`, `zeta.com`, each with `id`, `domain` and `category`

#### Scenario: List failure is not an empty list
File: `apps/web/src/lib/category-overrides.test.ts`
- **GIVEN** the fake select returns an error
- **WHEN** `listCategoryOverrides(client)` is called
- **THEN** the result is `{ ok: false, error: "failed" }`

#### Scenario: Remove an override
File: `apps/web/src/lib/category-overrides.test.ts`
- **GIVEN** the fake delete returns one row
- **WHEN** `removeCategoryOverride(client, id)` is called
- **THEN** it deletes from `domain_categories` filtered by `id` and returns `{ ok: true }`

#### Scenario: Remove a missing or foreign override
File: `apps/web/src/lib/category-overrides.test.ts`
- **GIVEN** the fake delete returns zero rows
- **WHEN** `removeCategoryOverride(client, id)` is called
- **THEN** the result is `{ ok: false, error: "not_found" }`

#### Scenario: Remove store failure
File: `apps/web/src/lib/category-overrides.test.ts`
- **GIVEN** the fake delete returns an error
- **WHEN** `removeCategoryOverride(client, id)` is called
- **THEN** the result is `{ ok: false, error: "failed" }` and nothing throws

### Requirement: Category map
`buildCategoryMap` SHALL return one row per website from the seed list, global and family overrides, and the family's sites visited in the last 7 days, each with its current category, built-in category, source (`built-in`, `family`, `unlisted`) and, for `family`, the override's id and domain. Visited sites SHALL be marked and listed first, then the rest alphabetically. `loadCategoryMap` SHALL read with the session client in pages of 1000.

#### Scenario: Built-in, changed, unlisted and visited rows
File: `apps/web/src/lib/category-map.test.ts`
- **GIVEN** family overrides `vnexpress.net education` (id `ov-1`) and `youtube.com education` (id `ov-2`), no global overrides, and visited sites `vnexpress.net`, `kidsite.example` and `m.youtube.com`
- **WHEN** `buildCategoryMap` runs
- **THEN** `vnexpress.net` is `education`, built-in `news`, source `family`, override `ov-1`, visited
- **AND** `m.youtube.com` is `education`, built-in `entertainment`, source `family`, override `ov-2` on `youtube.com`
- **AND** `kidsite.example` is `other`, built-in `other`, source `unlisted`, visited
- **AND** `roblox.com` is `games`, source `built-in`, not visited, and every seed host has a row
- **AND** the three visited rows come first

#### Scenario: Global overrides count as built-in
File: `apps/web/src/lib/category-map.test.ts`
- **GIVEN** a global override `chess.com education` and no family overrides
- **WHEN** `describeDomain("chess.com")` runs
- **THEN** the category and built-in category are `education` and the source is `built-in`

#### Scenario: Loader pages and fails closed
File: `apps/web/src/lib/category-map.test.ts`
- **GIVEN** a fake client whose `domain_categories` read returns 1000 rows then 2, one child, and `usage_by_day` returning `kidsite.example`
- **WHEN** `loadCategoryMap(client, "Asia/Ho_Chi_Minh")` runs
- **THEN** it read `domain_categories` with ranges 0-999 and 1000-1999, called `usage_by_day` with `days` 7 and the timezone, and its rows include `kidsite.example`
- **AND** when any read returns an error the result is `{ ok: false }`

### Requirement: Category map page
`/dashboard/categories` SHALL render `CategoryMapView`: a "Check a website" form; for `?domain=` the site's current category, source and a change form pre-selecting it with a hidden `from`, plus "Reset to built-in" naming the built-in category when the family changed it; a confirmation after a change or reset; and a filterable table of the map. Labels are capitalised; styles come from `ui.ts` with no fixed widths.

#### Scenario: Checked site pre-selects its current category
File: `apps/web/src/components/category-map-view.test.ts`
- **WHEN** the view renders with `domain` `vnexpress.net` and a map where it is `news`, source `built-in`
- **THEN** the markup says `vnexpress.net` is in `News` (built-in)
- **AND** the change form has hidden `domain` `vnexpress.net` and `from` `news`, and its `<select>` has exactly the 9 categories with `news` selected

#### Scenario: Changed site offers reset to built-in
File: `apps/web/src/components/category-map-view.test.ts`
- **WHEN** the view renders with `domain` `vnexpress.net`, which is `education` from the family override `ov-1`, built-in `news`
- **THEN** the markup shows `Education`, `Built-in: News` and a reset form carrying `ov-1` whose button names `vnexpress.net`

#### Scenario: Confirmation messages
File: `apps/web/src/components/category-map-view.test.ts`
- **WHEN** the view renders with `changed` `{ domain: "vnexpress.net", from: "news", to: "education" }`, then with `reset` `{ domain: "vnexpress.net", category: "news" }`
- **THEN** the first markup contains `vnexpress.net: News → Education`
- **AND** the second says `vnexpress.net` is back to `News`

#### Scenario: Table lists the map with links to change
File: `apps/web/src/components/category-map-view.test.ts`
- **WHEN** the view renders a map with `vnexpress.net` (`education`, family, visited) and `roblox.com` (`games`, built-in)
- **THEN** each site appears with its capitalised category, a source label (`Your change`, `Built-in`, `Not in the list`) and a link to `/dashboard/categories?domain=<site>`
- **AND** a search input and a category filter with `All` and the 9 categories are present

#### Scenario: Errors and loading failure
File: `apps/web/src/components/category-map-view.test.ts`
- **WHEN** the view renders with error `invalid_domain`, `invalid_category`, `not_found` or `failed`, then with no map
- **THEN** each error has a distinct readable message
- **AND** without a map the markup says the categories could not be loaded and renders no table

#### Scenario: Actions confirm the change
File: `apps/web/src/app/dashboard/categories/actions.test.ts`
- **GIVEN** a session client that saves successfully
- **WHEN** `saveAction` runs with domain `vnexpress.net`, category `education` and `from` `news`, then with `from` `music`
- **THEN** the first redirect is `/dashboard/categories?domain=vnexpress.net&from=news&to=education`
- **AND** the second redirect carries no `from`

#### Scenario: Design tokens and width
File: `apps/web/src/components/category-map-view.test.ts`
- **WHEN** the view's source file is read
- **THEN** it imports from `./ui` and contains no `w-[`, `min-w-[` or `whitespace-nowrap`

### Requirement: School hosts are built-in on the category map
`describeDomain` SHALL report a host that the school rule categorises as source `built-in` with built-in category `education`.

#### Scenario: Visited school site
File: `apps/web/src/lib/category-map.test.ts`
- **WHEN** `describeDomain("vinschool.edu.vn")` runs with no overrides
- **THEN** the category and built-in category are `education` and the source is `built-in`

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
