## ADDED Requirements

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

## REMOVED Requirements

### Requirement: Categories page
**Reason**: Replaced by "Category map page". The page listed only family overrides and its form pre-selected the first category instead of the current one (#209).
**Migration**: `CategoryOverridesView` and its tests are replaced by `CategoryMapView`; saving and removing overrides keep the same actions and data access.
