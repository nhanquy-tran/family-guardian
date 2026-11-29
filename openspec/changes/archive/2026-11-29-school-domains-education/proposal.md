Depends on: none
Touches: domain-categories, category-overrides

# School sites default to Education

## Why
After #209, the Categories page showed that the owner's child uses `vinschool.edu.vn`, which the built-in list doesn't know, so it counts as Other. Schools and universities use `.edu` and `.edu.<country>` hosts, and the owner asked for them to count as Education by default.

## What changes
- `categorize` returns `education` for a host ending in `.edu`, or in `.edu.` followed by a two-letter country code, when neither an override nor the built-in list decides.
- The Categories page shows those sites as built-in, not "not in the list".

## Out of scope
Other school patterns (`k12`, `.ac.<cc>`), changing the extension release.
