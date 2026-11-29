## Decisions
- `apps/web/src/lib/category-map.ts` holds pure functions (`describeDomain`, `buildCategoryMap`) and one loader (`loadCategoryMap`). The page stays thin (apps/web/CLAUDE.md).
- Built-in means the seed list plus global `domain_categories` rows (`family_id` null): both are Family Guardian's defaults. The built-in category is `categorize(domain, globalOverrides)`; the current category also applies family overrides, family winning, the same order as `loadUsage` and the rules endpoint.
- A family override applies to its domain and subdomains (the `categorize` lookup path), so a row for `m.youtube.com` covered by an override on `youtube.com` is `family` and its reset removes the `youtube.com` override. The row names the override's domain.
- Visited sites come from the existing `usage_by_day` RPC per child (7 days, paged with `.range()`), never from raw `usage_minutes` (apps/web/CLAUDE.md, platform notes). `domain_categories` is also read in pages of 1000.
- The change form carries a hidden `from` field with the category shown. The action uses it only for the confirmation message, after validating it against `CATEGORIES`; a tampered value changes nothing but the message.
- Filtering is client-side (about 200 rows) in a small client component; the full table renders on the server, so it works without JavaScript.
- Category names are shown capitalised (`categoryLabel`), values stay lowercase.

## Data model
None. No table, column or migration.

## Contracts
None. The extension and device API are unchanged.

## Failure modes
- A failed `domain_categories`, `children` or `usage_by_day` read shows "Categories could not be loaded", never a partial mapping.
- Save or reset errors keep today's messages.

## Alternatives
Listing only visited sites hides the defaults the owner asked to see. Moving the mapping into SQL would duplicate the seed list (ADR-less structural change).

## ADR impact
None.
