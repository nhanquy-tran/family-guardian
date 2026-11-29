Depends on: none
Touches: category-overrides, usage-dashboard

# Categories page shows the full site-to-category mapping (#209)

## Why
The owner explored the dashboard on 29 Nov. The Categories page lists only family overrides ("No overrides yet"), so a parent never sees the built-in mapping of 157 sites. "Change category" opens a form that pre-selects `education` (the first option) instead of the site's current category, so a parent can't tell what they are changing from.

## What changes
- A pure `category-map` module builds one row per website: every built-in site, every global and family override, and every site a child of the family visited in the last 7 days. Each row has its current category, the built-in category and the source (`built-in`, `family` or `unlisted`).
- The Categories page shows the mapping with a search box and a category filter, a "Check a website" form, and for the checked site its current category, a change form that pre-selects it, and "Reset to built-in" when the family changed it.
- After a change the page confirms "<site>: <Old> → <New>"; after a reset it names the restored category.
- Usage "Top sites" shows each site's category next to "Change category".

## Out of scope
What the extension receives (rules and overrides are unchanged), new stored data, global overrides editing, bulk changes.
