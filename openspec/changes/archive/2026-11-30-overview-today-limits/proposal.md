Depends on: none
Touches: daily-limits

# Today's limits on the overview (#235)

## Why
The approved design v1 has a "Today's limits" card on the overview. It was left out of #231 because the overview did not load today's usage per category. Parents want to see, without opening each child's rules, how much of each limit is used today.

## What changes
- `loadTodayLimits` reads, with the parent's session client, the children, their daily limits, the category overrides and today's usage per domain (`usage_by_day`, 1 day), on the family's timezone day, which is the day the extension enforces.
- `summarizeLimits` turns that into one row per limit: minutes used, the limit and whether it is reached.
- The overview shows one "Today's limits" card per child: a headline (Within limits, `<Category> limit reached`, `N limits reached`, No daily limits), a row per limit with "X of Y min" and a bar in the category colour, the allowed hours when set, and a link to Rules & limits.
- A failed read shows an alert instead of the cards; the rest of the overview still renders.

## Out of scope
New tables, migrations or routes. Changing limits from the overview.
