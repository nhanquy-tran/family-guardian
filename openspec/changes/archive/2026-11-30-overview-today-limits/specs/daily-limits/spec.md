## ADDED Requirements

### Requirement: Today's limit usage is summarised per child
`summarizeLimits` SHALL return one row per daily limit, in category list order, with the limit in minutes, the seconds used today in that category (domains categorised with the family's overrides) and `reached` when the used seconds are at least the limit times 60.

#### Scenario: Usage counted per limited category
File: `apps/web/src/lib/today-limits.test.ts`
- **WHEN** `summarizeLimits` gets limits games 60 and social 30, usage roblox.com 1320 s, youtube.com 600 s and example.com 1800 s with an override example.com → social
- **THEN** it returns games 1320 s not reached and social 1800 s reached, in that order, and no row for entertainment

### Requirement: Today's limit usage is read on the family's day
`loadTodayLimits` SHALL read the children, `child_category_limits`, `domain_categories` and, for each child with a limit, `usage_by_day` for 1 day, with the parent's session client, on the family's timezone (the page's timezone when the family has none). Every list read SHALL be paged with `.range()`. Any failed read SHALL return `{ status: "error" }` and no partial data.

#### Scenario: Family timezone and paged reads
File: `apps/web/src/lib/today-limits.test.ts`
- **WHEN** `loadTodayLimits` runs for a family with timezone `Asia/Ho_Chi_Minh`, a child with a games limit and a child with nothing set
- **THEN** `usage_by_day` is called once, for the child with the limit, with `tz` `Asia/Ho_Chi_Minh` and `days` 1, every list read uses `.range()`, and the child with nothing set has no rows

#### Scenario: A failed read fails closed
File: `apps/web/src/lib/today-limits.test.ts`
- **WHEN** the read of `child_category_limits`, `domain_categories` or `usage_by_day` fails
- **THEN** `loadTodayLimits` returns `{ status: "error" }`

### Requirement: Today's limits card on the overview
The overview SHALL render a "Today's limits" card per child (`TodayLimitsView`): the child's name, a headline (`Within limits`, `<Category> limit reached`, `<N> limits reached` or `No daily limits`), one row per limit with the category, `X of Y min` and a bar in the category colour, the allowed hours when set, and a link to the child's Rules & limits page. On `{ status: "error" }` it SHALL show an alert `Could not load today's limits.` and the rest of the overview SHALL still render.

#### Scenario: Rows and headline
File: `apps/web/src/components/today-limits-view.test.ts`
- **WHEN** a child has games 22 of 60 min and social 30 of 30 min, and allowed hours 07:00 to 21:30
- **THEN** the markup shows `Today's limits`, the name, `Social limit reached`, `22 of 60 min`, `30 of 30 min`, `07:00 to 21:30` and a link to `/dashboard/children/<id>/rules`

#### Scenario: No limits and within limits
File: `apps/web/src/components/today-limits-view.test.ts`
- **WHEN** one child has no limits and another has a limit not reached
- **THEN** the first card says `No daily limits` with a link to set them, and the second says `Within limits`

#### Scenario: Failure keeps the overview
File: `apps/web/src/app/dashboard/pages.test.tsx`
- **WHEN** the limits read fails on the overview
- **THEN** the page shows `Could not load today's limits.` and still shows the Overview heading
